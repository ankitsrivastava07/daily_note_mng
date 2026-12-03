package com.daily_notes.notes.collaboration.service;

import com.daily_notes.notes.collaboration.dto.ChatAttachmentDto;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.*;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;

import java.time.Duration;

@Service
public class ChatS3Service {

    private static final Logger log =
            LoggerFactory.getLogger(ChatS3Service.class);

    private final S3Client s3Client;
    private final S3Presigner s3Presigner;

    @Value("${aws.s3.bucket-name}")
    private String bucketName;

    public ChatS3Service(
            S3Client s3Client,
            S3Presigner s3Presigner) {

        this.s3Client = s3Client;
        this.s3Presigner = s3Presigner;
    }

    public ChatAttachmentDto getAttachment(String referenceId) {

        log.info("Starting attachment fetch. referenceId={}", referenceId);

        try {
            String prefix = "chat/" + referenceId + "/";

            log.info("Searching S3 object. bucket={}, prefix={}",
                    bucketName, prefix);

            ListObjectsV2Response objects = s3Client.listObjectsV2(
                    ListObjectsV2Request.builder()
                            .bucket(bucketName)
                            .prefix(prefix)
                            .build()
            );

            log.info("S3 search completed. referenceId={}, objectCount={}",
                    referenceId, objects.contents().size());

            S3Object file = objects.contents()
                    .stream()
                    .filter(obj -> !obj.key().endsWith("/"))
                    .findFirst()
                    .orElseThrow(() ->
                            new RuntimeException(
                                    "File not found for referenceId: " + referenceId));

            log.info("S3 file found. referenceId={}, key={}",
                    referenceId, file.key());

            HeadObjectResponse metadata = s3Client.headObject(
                    HeadObjectRequest.builder()
                            .bucket(bucketName)
                            .key(file.key())
                            .build()
            );

            log.info("S3 metadata fetched. referenceId={}, contentType={}, fileSize={}",
                    referenceId, metadata.contentType(),
                    metadata.contentLength());

            GetObjectRequest getRequest = GetObjectRequest.builder()
                    .bucket(bucketName)
                    .key(file.key())
                    .build();

            GetObjectPresignRequest presignRequest =
                    GetObjectPresignRequest.builder()
                            .signatureDuration(Duration.ofMinutes(15))
                            .getObjectRequest(getRequest)
                            .build();

            String downloadUrl = s3Presigner
                    .presignGetObject(presignRequest)
                    .url()
                    .toString();

            log.info("Presigned download URL generated. referenceId={}",
                    referenceId);

            ChatAttachmentDto dto = new ChatAttachmentDto();

            dto.setReferenceId(referenceId);
            dto.setFileName(
                    file.key().substring(file.key().lastIndexOf("/") + 1));
            dto.setContentType(metadata.contentType());
            dto.setFileSize(metadata.contentLength());
            dto.setDownloadUrl(downloadUrl);

            log.info("Attachment fetch completed successfully. referenceId={}",
                    referenceId);

            return dto;

        } catch (Exception ex) {

            log.error("Attachment fetch failed. referenceId={}",
                    referenceId, ex);

            throw ex;
        }
    }
}
