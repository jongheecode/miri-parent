# 베타·운영 서버 이미지 (AWS ECS 등). 빌드: docker build -t miri-server server/
FROM eclipse-temurin:17-jdk AS build
WORKDIR /app
COPY . .
RUN ./gradlew bootJar --no-daemon -x test && cp build/libs/*-SNAPSHOT.jar app.jar

FROM eclipse-temurin:17-jre
WORKDIR /app
COPY --from=build /app/app.jar app.jar
# 설정은 모두 환경 변수로 (DATABASE_URL, POSTGRES_USER, POSTGRES_PASSWORD, JWT_SECRET, ANTHROPIC_API_KEY, ADMIN_TOKEN …)
ENV DEV_TOOLS=false
EXPOSE 8080
USER 1000
ENTRYPOINT ["java", "-jar", "app.jar"]
