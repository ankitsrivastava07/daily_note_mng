package com.daily_note_dms.documents.attachement.service;

import com.daily_note_dms.documents.dto.ApiResponse;
import com.daily_note_dms.documents.dto.CreatePresignedUrlRequest;
import com.daily_note_dms.documents.dto.DmsFileResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.ListObjectsV2Request;
import software.amazon.awssdk.services.s3.model.ListObjectsV2Response;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;
import software.amazon.awssdk.services.s3.presigner.model.PresignedPutObjectRequest;
import software.amazon.awssdk.services.s3.presigner.model.PutObjectPresignRequest;

import java.time.Duration;
import java.util.List;
import java.util.stream.Collectors;

@Service
public class S3FileService {

    private final S3Presigner s3Presigner;

    @Value("${aws.s3.bucket-name-doc}")
    private String bucketName;

    private final S3Client s3Client;

    public S3FileService(S3Presigner s3Presigner, S3Client s3Client) {
        this.s3Presigner = s3Presigner;
        this.s3Client = s3Client;
    }

   /* public String getDownloadUrl(String objectKey) {
        GetObjectRequest getObjectRequest = GetObjectRequest.builder()
                .bucket(bucketName)
                .key(objectKey)
                .build();

        GetObjectPresignRequest presignRequest = GetObjectPresignRequest.builder()
                .signatureDuration(Duration.ofMinutes(15)) // URL valid for 15 minutes
                .getObjectRequest(getObjectRequest)
                .build();

        return s3Presigner.presignGetObject(presignRequest).url().toString();
    }*/

    public String createPresignedURL(CreatePresignedUrlRequest createPresignedUrlRequest) {
        //String path = dmsConstant.getS3BucketFolder(createPresignedUrlRequest.contentType());
        String objectKey = createPresignedUrlRequest.referenceId() + "/" + System.currentTimeMillis() + "_" + createPresignedUrlRequest.fileName();

        // 2. Lock ContentType into the AWS S3 signature
        PutObjectRequest objectRequest = PutObjectRequest.builder()
                .bucket(bucketName)
                .key(objectKey)
                .contentType(createPresignedUrlRequest.contentType())
                .build();

        PutObjectPresignRequest presignRequest = PutObjectPresignRequest.builder()
                .signatureDuration(Duration.ofMinutes(5))
                .putObjectRequest(objectRequest)
                .build();

        PresignedPutObjectRequest presignedRequest = s3Presigner.presignPutObject(presignRequest);

        return presignedRequest.url().toString();
    }

    public ApiResponse generateUploadUrlFallback(CreatePresignedUrlRequest createPresignedUrlRequest) {
        return new ApiResponse()
                .message("Presigned URL Generation Failed")
                .status(Boolean.FALSE);
    }

    public List<DmsFileResponse> getAllFiles(String referenceId) {
        String folderPrefix = referenceId.endsWith("/") ? referenceId : referenceId + "/";

        ListObjectsV2Response response = s3Client.listObjectsV2(
                ListObjectsV2Request.builder()
                        .bucket(bucketName)
                        .prefix(folderPrefix)
                        .build()
        );

        return response.contents()
                .stream()
                .filter(obj -> !obj.key().endsWith("/"))
                .limit(3)
                .map(obj -> {
                    String key = obj.key();
                    String fileName = key.substring(key.lastIndexOf("/") + 1);
                    String downloadUrl = generateDownloadUrl(key);
                    return new DmsFileResponse(downloadUrl, fileName);
                })
                .collect(Collectors.toList());
    }

    public String generateDownloadUrl(String objectKey) {
        GetObjectRequest getObjectRequest = GetObjectRequest.builder()
                .bucket(bucketName)
                .key(objectKey)
                .build();

        GetObjectPresignRequest presignRequest = GetObjectPresignRequest.builder()
                .signatureDuration(Duration.ofMinutes(15))
                .getObjectRequest(getObjectRequest)
                .build();

        return s3Presigner.presignGetObject(presignRequest).url().toString();
    }
}
