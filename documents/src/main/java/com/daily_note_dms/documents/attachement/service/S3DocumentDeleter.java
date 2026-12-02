package com.daily_note_dms.documents.attachement.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.*;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

@Service
public class S3DocumentDeleter {

    private static final Logger log = LoggerFactory.getLogger(S3DocumentDeleter.class);
    private static final Pattern SAFE_SEGMENT = Pattern.compile("^[A-Za-z0-9][A-Za-z0-9_.@-]{0,127}$");

    private final S3Client s3;
    private final String bucket;
    private final String documentFolder;
    private final boolean versioned;

    public S3DocumentDeleter(S3Client s3,
                             @Value("${aws.s3.bucket-name}") String bucket,
                             @Value("${aws.s3.document-folder}") String documentFolder,
                             @Value("${aws.s3.versioned:false}") boolean versioned) {
        this.s3 = s3;
        this.bucket = bucket;
        this.documentFolder = documentFolder;
        this.versioned = versioned;
    }

    public int deleteByRefId(String userId, String refId) {
        String prefix = documentFolder + userId + "/" + refId + "/";   // trailing "/" zaroori
        return versioned ? deleteAllVersions(prefix) : deleteCurrentObjects(prefix);
    }

    private int deleteCurrentObjects(String prefix) {
        int total = 0;
        String token = null;
        do {
            ListObjectsV2Response page = s3.listObjectsV2(ListObjectsV2Request.builder()
                    .bucket(bucket).prefix(prefix).continuationToken(token).build());

            List<ObjectIdentifier> ids = new ArrayList<>();
            page.contents().forEach(o -> ids.add(ObjectIdentifier.builder().key(o.key()).build()));
            total += deleteBatch(ids);

            token = Boolean.TRUE.equals(page.isTruncated()) ? page.nextContinuationToken() : null;
        } while (token != null);
        return total;
    }

    private int deleteAllVersions(String prefix) {
        int total = 0;
        String keyMarker = null, versionMarker = null;
        boolean more;
        do {
            ListObjectVersionsResponse page = s3.listObjectVersions(ListObjectVersionsRequest.builder()
                    .bucket(bucket).prefix(prefix)
                    .keyMarker(keyMarker).versionIdMarker(versionMarker).build());

            List<ObjectIdentifier> ids = new ArrayList<>();
            page.versions().forEach(v -> ids.add(
                    ObjectIdentifier.builder().key(v.key()).versionId(v.versionId()).build()));
            page.deleteMarkers().forEach(m -> ids.add(
                    ObjectIdentifier.builder().key(m.key()).versionId(m.versionId()).build()));
            total += deleteBatch(ids);

            more = Boolean.TRUE.equals(page.isTruncated());
            keyMarker = page.nextKeyMarker();
            versionMarker = page.nextVersionIdMarker();
        } while (more);
        return total;
    }

    private int deleteBatch(List<ObjectIdentifier> ids) {
        if (ids.isEmpty()) return 0;
        DeleteObjectsResponse resp = s3.deleteObjects(DeleteObjectsRequest.builder()
                .bucket(bucket)
                .delete(Delete.builder().objects(ids).quiet(true).build())
                .build());
        if (!resp.errors().isEmpty()) {
            throw new S3DeleteException("S3 delete failed for " + resp.errors().size()
                    + " object(s), firstCode=" + resp.errors().get(0).code());
        }
        return ids.size();
    }

    public static class S3DeleteException extends RuntimeException {
        public S3DeleteException(String message) {
            super(message);
        }
    }
}