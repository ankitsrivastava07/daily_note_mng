package com.dailynote.authentication.common.util;

import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.util.Base64;

public class RsaKeyGenerator {

    public static void main(String[] args) throws Exception {

        System.out.println("Generating RSA key pair");

        KeyPairGenerator generator =
                KeyPairGenerator.getInstance("RSA");

        generator.initialize(2048);

        KeyPair keyPair = generator.generateKeyPair();

        String privateKey = """
                -----BEGIN PRIVATE KEY-----
                %s
                -----END PRIVATE KEY-----
                """.formatted(
                Base64.getMimeEncoder(64, new byte[]{'\n'})
                        .encodeToString(keyPair.getPrivate().getEncoded())
        );

        String publicKey = """
                -----BEGIN PUBLIC KEY-----
                %s
                -----END PUBLIC KEY-----
                """.formatted(
                Base64.getMimeEncoder(64, new byte[]{'\n'})
                        .encodeToString(keyPair.getPublic().getEncoded())
        );

        Path keyDirectory = Path.of("src/main/resources/keys");

        Files.createDirectories(keyDirectory);

        Files.writeString(
                keyDirectory.resolve("private.pem"),
                privateKey
        );

        Files.writeString(
                keyDirectory.resolve("public.pem"),
                publicKey
        );

        System.out.println("RSA key pair generated successfully");
        System.out.println("Private key saved: keys/private.pem");
        System.out.println("Public key saved: keys/public.pem");
    }
}
