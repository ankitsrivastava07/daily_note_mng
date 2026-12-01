package com.daily_note_dms.documents.service;

import com.daily_note_dms.documents.dto.ApiResponse;
import com.daily_note_dms.documents.dto.CreatePresignedUrlRequest;
import com.daily_note_dms.documents.dto.DmsFileResponse;
import com.daily_note_dms.documents.utillity.DMSConstant;
//import io.github.resilience4j.bulkhead.annotation.Bulkhead;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.*;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;
import software.amazon.awssdk.services.s3.presigner.model.PresignedPutObjectRequest;
import software.amazon.awssdk.services.s3.presigner.model.PutObjectPresignRequest;

import java.time.Duration;
import java.util.List;
import java.util.stream.Collectors;

@Service
public class S3ServiceImpl implements S3Service {

    @Value("${aws.s3.bucket-name}")
    private String bucketName;

    private final S3Presigner s3Presigner;
    private final S3Client s3Client;
    private final Logger logger = LoggerFactory.getLogger(this.getClass());

    public S3ServiceImpl(S3Presigner s3Presigner, S3Client s3Client) {
        this.s3Presigner = s3Presigner;
        this.s3Client = s3Client;
    }

    @Override
    /*@Bulkhead(name = "GENERATE_PRESIGNED_URL",
            type = Bulkhead.Type.SEMAPHORE
            , fallbackMethod = "generateUploadUrlFallbackMethod")*/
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

    public String createPresignedURL(CreatePresignedUrlRequest
                                             createPresignedUrlRequest,
                                     String uuid) {
        String contentType = createPresignedUrlRequest.contentType();
        String objectKey = createPresignedUrlRequest.userId() +
                "/" + createPresignedUrlRequest.referenceId() + "/"
                + uuid + "." +
                contentType
                        .substring(contentType.lastIndexOf("/") + 1);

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

/*    public ApiResponse generateUploadUrlFallback(CreatePresignedUrlRequest createPresignedUrlRequest) {
        return new ApiResponse()
                .message("Presigned URL Generation Failed")
                .status(Boolean.FALSE);
    }*/

    public List<DmsFileResponse> getAllDocumentByReferenceId(String referenceId, String userId) {
        String folderPrefix = userId + "/" + referenceId;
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

                    return new DmsFileResponse(downloadUrl, fileName, key);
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

    public void deleteFileFromS3(String referenceId, String objectKey) {
        logger.info("Delete file from S3 for reference id {} " +
                "and Object key : {}", referenceId, objectKey);
        try {
            DeleteObjectRequest deleteRequest = DeleteObjectRequest.builder()
                    .bucket(bucketName)
                    .key(objectKey)
                    .build();
            DeleteObjectResponse deleteResponse = s3Client.deleteObject(deleteRequest);
            logger.info("Deleted file Response {}", deleteResponse
                    .sdkHttpResponse()
                    .statusText()
                    .get());
        } catch (S3Exception ex) {
            throw new ResponseStatusException(
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    "Failed to delete file from S3: " + ex.awsErrorDetails().errorMessage(),
                    ex
            );
        }
    }
}