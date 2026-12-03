package com.daily_notes.notes.collaboration.dto;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.*;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;

import java.time.Duration;

@Service
public class ChatS3Service {

    private final S3Client s3Client;
    private final S3Presigner s3Presigner;

    @Value("${aws.s3.bucket-name}")
    private String bucketName;

    public ChatS3Service(S3Client s3Client,
                         S3Presigner s3Presigner) {
        this.s3Client = s3Client;
        this.s3Presigner = s3Presigner;
    }

    public ChatAttachmentDto getAttachment(String referenceId) {

        String prefix = "chat/" + referenceId + "/";

        ListObjectsV2Response objects = s3Client.listObjectsV2(
                ListObjectsV2Request.builder()
                        .bucket(bucketName)
                        .prefix(prefix)
                        .build()
        );

        S3Object file = objects.contents()
                .stream()
                .filter(obj -> !obj.key().endsWith("/"))
                .findFirst()
                .orElseThrow(() ->
                        new RuntimeException("File not found"));

        HeadObjectResponse metadata = s3Client.headObject(
                HeadObjectRequest.builder()
                        .bucket(bucketName)
                        .key(file.key())
                        .build()
        );

        GetObjectRequest getRequest = GetObjectRequest.builder()
                .bucket(bucketName)
                .key(file.key())
                .build();

        GetObjectPresignRequest presignRequest =
                GetObjectPresignRequest.builder()
                        .signatureDuration(Duration.ofMinutes(15))
                        .getObjectRequest(getRequest)
                        .build();

        String downloadUrl = s3Presigner.presignGetObject(
                presignRequest
        ).url().toString();

        ChatAttachmentDto dto = new ChatAttachmentDto();
        dto.setReferenceId(referenceId);
        dto.setFileName(file.key().substring(file.key().lastIndexOf("/") + 1));
        dto.setContentType(metadata.contentType());
        dto.setFileSize(metadata.contentLength());
        dto.setDownloadUrl(downloadUrl);

        return dto;
    }
}