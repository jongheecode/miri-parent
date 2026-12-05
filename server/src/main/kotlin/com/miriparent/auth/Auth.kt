package com.miriparent.auth

import com.nimbusds.jose.jwk.source.ImmutableSecret
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.security.config.annotation.web.builders.HttpSecurity
import org.springframework.security.config.http.SessionCreationPolicy
import org.springframework.security.oauth2.jose.jws.MacAlgorithm
import org.springframework.security.oauth2.jwt.JwsHeader
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.security.oauth2.jwt.JwtClaimsSet
import org.springframework.security.oauth2.jwt.JwtDecoder
import org.springframework.security.oauth2.jwt.JwtEncoder
import org.springframework.security.oauth2.jwt.JwtEncoderParameters
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder
import org.springframework.security.web.SecurityFilterChain
import org.springframework.stereotype.Service
import org.springframework.web.bind.annotation.ExceptionHandler
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.server.ResponseStatusException
import java.time.Clock
import java.time.Duration
import javax.crypto.spec.SecretKeySpec

@Configuration
class SecurityConfig(
    private val props: AuthProperties,
) {
    private val key =
        props.jwtSecret.toByteArray().let {
            require(it.size >= 32) { "JWT_SECRET은 32바이트 이상이어야 한다 (.env 확인)" }
            SecretKeySpec(it, "HmacSHA256")
        }

    @Bean
    fun jwtEncoder(): JwtEncoder = NimbusJwtEncoder(ImmutableSecret(key))

    @Bean
    fun jwtDecoder(): JwtDecoder = NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build()

    /** 웹 미리보기(Expo web)에서 부를 수 있게. 앱(네이티브)은 CORS와 상관없다 */
    private fun corsSource() =
        org.springframework.web.cors.UrlBasedCorsConfigurationSource().apply {
            registerCorsConfiguration(
                "/**",
                org.springframework.web.cors.CorsConfiguration().apply {
                    allowedOrigins = props.corsOrigins
                    allowedMethods = listOf("GET", "POST", "PUT", "DELETE")
                    allowedHeaders = listOf("Authorization", "Content-Type")
                },
            )
        }

    @Bean
    fun filterChain(http: HttpSecurity): SecurityFilterChain =
        http
            .csrf { it.disable() }
            .cors { it.configurationSource(corsSource()) }
            .sessionManagement { it.sessionCreationPolicy(SessionCreationPolicy.STATELESS) }
            .authorizeHttpRequests {
                it.requestMatchers("/health", "/auth/**", "/admin/**").permitAll() // /admin은 AdminController가 ADMIN_TOKEN으로 막는다
                it.anyRequest().authenticated()
            }.oauth2ResourceServer { it.jwt {} }
            .build()
}

@Service
class AuthService(
    verifiers: List<IdentityVerifier>,
    private val jdbc: JdbcClient,
    private val encoder: JwtEncoder,
    private val props: AuthProperties,
    private val clock: Clock,
) {
    private val byProvider = verifiers.associateBy { it.provider }

    /** 제공자 토큰을 확인하고 사용자를 만들거나 찾아, 우리 서버의 액세스 토큰을 돌려준다 */
    fun login(
        provider: String,
        token: String,
    ): LoginResult {
        val verifier =
            byProvider[provider] ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "모르는 로그인 방식")
        val id = verifier.verify(token)
        val userId =
            jdbc
                .sql(
                    """
                    insert into users (auth_provider, auth_subject, email) values (?, ?, ?)
                    on conflict (auth_provider, auth_subject) do update set email = coalesce(excluded.email, users.email)
                    returning id
                    """,
                ).param(provider)
                .param(id.subject)
                .param(id.email)
                .query(Long::class.java)
                .single()
        val now = clock.instant()
        val claims =
            JwtClaimsSet
                .builder()
                .subject(userId.toString())
                .issuedAt(now)
                .expiresAt(now.plus(Duration.ofDays(props.tokenDays)))
                .build()
        val jwt = encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
        return LoginResult(jwt.tokenValue, userId)
    }
}

data class LoginRequest(
    val token: String,
)

data class LoginResult(
    val accessToken: String,
    val userId: Long,
)

/** 로그인한 사용자 id (JWT subject) */
val Jwt.userId: Long get() = requireNotNull(subject).toLong()

data class KakaoCodeRequest(
    val code: String,
    val redirectUri: String,
    val codeVerifier: String? = null,
)

@RestController
class AuthController(
    private val auth: AuthService,
    private val kakao: KakaoCodeExchanger,
) {
    /**
     * 카카오 로그인 창이 돌아오는 주소 (카카오는 http/https 주소만 등록할 수 있다).
     * 받은 code·state를 그대로 앱 스킴(miriparent://kakao)으로 넘긴다. 돌아갈 곳은 고정이라 다른 곳으로 보낼 수 없다
     */
    @org.springframework.web.bind.annotation.GetMapping("/auth/kakao/callback")
    fun kakaoCallback(
        @org.springframework.web.bind.annotation.RequestParam params: Map<String, String>,
    ): org.springframework.http.ResponseEntity<Void> {
        val query =
            params
                .filterKeys { it in setOf("code", "state", "error", "error_description") }
                .map { (k, v) -> "$k=" + java.net.URLEncoder.encode(v, Charsets.UTF_8) }
                .joinToString("&")
        return org.springframework.http.ResponseEntity
            .status(HttpStatus.FOUND)
            .location(java.net.URI.create("miriparent://kakao?$query"))
            .build()
    }

    /** 카카오: 앱이 받아 온 인가 코드를 서버가 토큰으로 바꾸고, 그 토큰을 KakaoVerifier로 확인해 로그인한다 */
    @PostMapping("/auth/kakao/code")
    fun kakaoCode(
        @RequestBody body: KakaoCodeRequest,
    ) = auth.login("kakao", kakao.exchange(body.code, body.redirectUri, body.codeVerifier))

    @PostMapping("/auth/{provider}")
    fun login(
        @PathVariable provider: String,
        @RequestBody body: LoginRequest,
    ) = auth.login(provider, body.token)

    @ExceptionHandler(InvalidLoginException::class)
    @ResponseStatus(HttpStatus.UNAUTHORIZED)
    fun invalid(e: InvalidLoginException) = mapOf("error" to e.message)
}
