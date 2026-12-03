package com.miriparent.auth

import org.springframework.boot.context.properties.ConfigurationProperties
import org.springframework.stereotype.Component
import org.springframework.web.client.RestClient
import org.springframework.web.client.body

data class Identity(
    val subject: String,
    val email: String?,
)

class InvalidLoginException(
    message: String,
) : RuntimeException(message)

/** 소셜 로그인 제공자가 준 토큰을 확인해 사용자 식별자를 얻는다 */
interface IdentityVerifier {
    val provider: String

    fun verify(token: String): Identity
}

@ConfigurationProperties("miri.auth")
data class AuthProperties(
    val jwtSecret: String = "",
    val tokenDays: Long = 30,
    val kakaoAppId: Long? = null,
    val googleClientIds: List<String> = emptyList(),
    val devLogin: Boolean = false,
    val corsOrigins: List<String> = listOf("http://localhost:8081"),
)

/** 카카오 액세스 토큰: 우리 앱(app_id)에서 발급된 토큰인지 확인한다 */
@Component
class KakaoVerifier(
    private val props: AuthProperties,
    builder: RestClient.Builder = RestClient.builder(),
) : IdentityVerifier {
    override val provider = "kakao"
    private val client = builder.baseUrl("https://kapi.kakao.com").build()

    private data class TokenInfo(
        val id: Long,
        val app_id: Long,
    )

    override fun verify(token: String): Identity {
        val appId = props.kakaoAppId ?: throw InvalidLoginException("카카오 로그인이 설정되지 않았다")
        val info =
            runCatching {
                client
                    .get()
                    .uri("/v1/user/access_token_info")
                    .header("Authorization", "Bearer $token")
                    .retrieve()
                    .body<TokenInfo>()
            }.getOrNull() ?: throw InvalidLoginException("카카오 토큰 확인 실패")
        if (info.app_id != appId) throw InvalidLoginException("다른 앱의 카카오 토큰")
        return Identity(info.id.toString(), null)
    }
}

/** 구글 ID 토큰: 구글 tokeninfo로 서명·만료를 확인하고, aud가 우리 클라이언트인지 본다 */
@Component
class GoogleVerifier(
    private val props: AuthProperties,
    builder: RestClient.Builder = RestClient.builder(),
) : IdentityVerifier {
    override val provider = "google"
    private val client = builder.baseUrl("https://oauth2.googleapis.com").build()

    private data class TokenInfo(
        val aud: String,
        val sub: String,
        val email: String? = null,
    )

    override fun verify(token: String): Identity {
        if (props.googleClientIds.isEmpty()) throw InvalidLoginException("구글 로그인이 설정되지 않았다")
        val info =
            runCatching {
                client
                    .get()
                    .uri { it.path("/tokeninfo").queryParam("id_token", token).build() }
                    .retrieve()
                    .body<TokenInfo>()
            }.getOrNull() ?: throw InvalidLoginException("구글 토큰 확인 실패")
        if (info.aud !in props.googleClientIds) throw InvalidLoginException("다른 앱의 구글 토큰")
        return Identity(info.sub, info.email)
    }
}

/** 로컬 개발·테스트 전용. miri.auth.dev-login=true일 때만 동작하고, 토큰 문자열을 그대로 식별자로 쓴다 */
@Component
class DevVerifier(
    private val props: AuthProperties,
) : IdentityVerifier {
    override val provider = "dev"

    override fun verify(token: String): Identity {
        if (!props.devLogin) throw InvalidLoginException("개발용 로그인이 꺼져 있다")
        if (token.isBlank()) throw InvalidLoginException("빈 토큰")
        return Identity(token, null)
    }
}
