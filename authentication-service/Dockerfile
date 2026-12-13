# Java 21 runtime
FROM eclipse-temurin:21-jre

# AWS Lambda Web Adapter
COPY --from=public.ecr.aws/awsguru/aws-lambda-adapter:0.9.1 \
    /lambda-adapter /opt/extensions/lambda-adapter

# Spring Boot configuration
ENV SERVER_PORT=8080
ENV JAVA_OPTS=""

WORKDIR /app

# Copy Spring Boot JAR
COPY target/*.jar app.jar

EXPOSE 8080

ENTRYPOINT ["sh", "-c", "java $JAVA_OPTS -jar app.jar"]
