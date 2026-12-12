
# ==========================================
# Stage 1: Build Spring Boot application
# ==========================================
FROM maven:3.9-eclipse-temurin-17 AS build

WORKDIR /app

# Copy pom first for Docker build cache
COPY pom.xml .

# Download dependencies
RUN mvn -B dependency:go-offline

# Copy source code
COPY src ./src

# Build application
RUN mvn -B clean package -DskipTests

# ==========================================
# Stage 2: Runtime
# ==========================================
FROM eclipse-temurin:17-jre

WORKDIR /app

# AWS Lambda Web Adapter
COPY --from=446394402725.dkr.ecr.ap-south-1.amazonaws.com/aws-lambda-adapter:1.1.0 \
    /lambda-adapter /opt/extensions/lambda-adapter

# Copy Spring Boot executable JAR
COPY --from=build /app/target/*.jar app.jar

# Application port
ENV SERVER_PORT=8080
ENV PORT=8080

# Lambda Web Adapter configuration
ENV AWS_LWA_PORT=8080
ENV AWS_LWA_READINESS_CHECK_PATH=/actuator/health/liveness
ENV AWS_LWA_READINESS_CHECK_PROTOCOL=http
ENV AWS_LWA_READINESS_CHECK_TIMEOUT=60

EXPOSE 8080

# JVM startup optimization - benchmark against existing configuration
ENTRYPOINT ["java", "-XX:+TieredCompilation", "-XX:TieredStopAtLevel=1", "-Xshare:auto", "-jar", "app.jar"]