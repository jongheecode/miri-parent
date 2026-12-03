package com.miriparent

import org.springframework.boot.autoconfigure.SpringBootApplication
import org.springframework.boot.runApplication

@SpringBootApplication
class MiriApplication

fun main(args: Array<String>) {
    runApplication<MiriApplication>(*args)
}
