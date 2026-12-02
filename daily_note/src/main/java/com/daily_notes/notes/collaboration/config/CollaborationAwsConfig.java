package com.daily_notes.notes.collaboration.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.apigatewaymanagementapi.ApiGatewayManagementApiClient;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;

import java.net.URI;

@Configuration
public class CollaborationAwsConfig {

    @Value("${aws.region:ap-south-1}")
    private String awsRegion;

    @Value("${aws.websocket.callback-url:https://amazonaws.com}")
    private String wsCallbackUrl;

    @Bean(name = "collaborationDynamoDbClient")
    public DynamoDbClient collaborationDynamoDbClient() {
        return DynamoDbClient.builder().region(Region.of(awsRegion)).build();
    }

    @Bean(name = "collaborationS3Presigner")
    public S3Presigner collaborationS3Presigner() {
        return S3Presigner.builder().region(Region.of(awsRegion)).build();
    }

    @Bean(name = "collaborationWsClient")
    public ApiGatewayManagementApiClient collaborationWsClient() {
        return ApiGatewayManagementApiClient.builder()
                .endpointOverride(URI.create(wsCallbackUrl))
                .region(Region.of(awsRegion))
                .build();
    }
}
