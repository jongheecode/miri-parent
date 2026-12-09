package com.miriparent.api

import com.miriparent.auth.userId
import com.miriparent.child.ChildRow
import com.miriparent.image.FaceArt
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.security.oauth2.jwt.Jwt
import org.springframework.stereotype.Component
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.server.ResponseStatusException
import java.io.ByteArrayInputStream
import java.util.Base64
import javax.imageio.ImageIO

data class FaceRequest(
    val image: String, // base64 (data: 접두어가 있어도 된다)
    val consent: Boolean,
)

/** base64 사진을 풀고 진짜 사진인지, 너무 크지 않은지 본다. 아니면 400/413 */
fun decodeImage(
    image: String,
    maxBytes: Int,
    maxSide: Int,
): ByteArray {
    val bytes =
        runCatching { Base64.getMimeDecoder().decode(image.substringAfter("base64,")) }
            .getOrElse { throw ResponseStatusException(HttpStatus.BAD_REQUEST, "사진을 읽지 못했다") }
    if (bytes.size > maxBytes) throw ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE, "사진이 너무 크다")
    // 픽셀을 풀지 않고 머리말로 크기만 본다 (작은 파일이 거대한 크기를 주장해 메모리를 터뜨리지 못하게)
    val size =
        runCatching {
            ImageIO.createImageInputStream(ByteArrayInputStream(bytes)).use { input ->
                val reader = ImageIO.getImageReaders(input).next()
                try {
                    reader.input = input
                    reader.getWidth(0) to reader.getHeight(0)
                } finally {
                    reader.dispose()
                }
            }
        }.getOrNull() ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "사진 파일이 아니다")
    if (size.first > maxSide || size.second > maxSide) throw ResponseStatusException(HttpStatus.BAD_REQUEST, "사진이 너무 크다")
    return bytes
}

/** 아이 얼굴 사진: 가족 중 한 사람이라도 사진을 올렸으면 보인다. 없으면 null (앱은 이니셜 아바타를 쓴다) */
@Component
class Faces(
    private val jdbc: JdbcClient,
) {
    fun has(familyId: Long): Boolean =
        jdbc
            .sql(
                "select exists(select 1 from family_member m join users u on u.id = m.user_id where m.family_id = ? and u.face_at is not null)",
            ).param(familyId)
            .query(Boolean::class.java)
            .single()

    fun of(
        child: ChildRow,
        age: Int,
    ): String? = if (has(child.familyId)) FaceArt.dataUri(FaceArt.childFace(child.seed, age)) else null
}

/**
 * 부모 얼굴 사진 (기획서 '실사 얼굴', '개인정보'). 본인 계정에서 본인 사진만, 따로 동의를 받고 올린다.
 * 아이 얼굴을 만드는 데만 쓰고 원본은 저장하지 않는다: 이미지인지 확인한 뒤 바로 버리고 올린 시각만 남긴다.
 * ponytail: 지금은 목업 생성(FaceArt)이라 사진 내용을 쓰지 않는다. 실제 생성은 여기서 사진을 넘기고 결과만 저장한다
 */
@RestController
class FaceController(
    private val jdbc: JdbcClient,
) {
    companion object {
        const val MAX_BYTES = 5 * 1024 * 1024
        const val MAX_SIDE = 8000
    }

    @PostMapping("/me/face")
    fun upload(
        @AuthenticationPrincipal jwt: Jwt,
        @RequestBody body: FaceRequest,
    ): Map<String, Boolean> {
        if (!body.consent) throw ResponseStatusException(HttpStatus.BAD_REQUEST, "사진 사용 동의가 필요하다")
        val bytes = decodeImage(body.image, MAX_BYTES, MAX_SIDE)
        bytes.fill(0) // 원본은 남기지 않는다
        jdbc
            .sql("update users set face_at = now() where id = ?")
            .param(jwt.userId)
            .update()
        return mapOf("hasFace" to true)
    }

    /** 사진 사용을 거둔다. 가족 누구도 사진이 없으면 아이 얼굴 사진도 사라지고 이니셜로 돌아간다 */
    @DeleteMapping("/me/face")
    fun remove(
        @AuthenticationPrincipal jwt: Jwt,
    ): Map<String, Boolean> {
        jdbc
            .sql("update users set face_at = null where id = ?")
            .param(jwt.userId)
            .update()
        return mapOf("hasFace" to false)
    }
}
