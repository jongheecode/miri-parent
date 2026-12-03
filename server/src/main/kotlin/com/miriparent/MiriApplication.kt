package com.miriparent

import org.springframework.boot.autoconfigure.SpringBootApplication
import org.springframework.boot.context.properties.ConfigurationPropertiesScan
import org.springframework.boot.runApplication
import org.springframework.context.annotation.Bean
import org.springframework.scheduling.annotation.EnableScheduling
import java.time.Clock
import java.time.ZoneId

@SpringBootApplication
@ConfigurationPropertiesScan
@EnableScheduling
class MiriApplication {
    /** 아이의 하루는 한국 시간 기준 */
    @Bean
    fun clock(): Clock = Clock.system(ZoneId.of("Asia/Seoul"))
}

fun main(args: Array<String>) {
    runApplication<MiriApplication>(*args)
}
