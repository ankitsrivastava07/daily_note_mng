
package com.daily_notes.notes.kafka;

import org.apache.kafka.clients.producer.ProducerConfig;
import org.apache.kafka.common.config.SaslConfigs;
import org.apache.kafka.common.config.SslConfigs;
import org.apache.kafka.common.serialization.StringSerializer;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;
import org.springframework.core.io.Resource;

import org.springframework.kafka.core.DefaultKafkaProducerFactory;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.core.ProducerFactory;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

@Configuration
public class KafkaConfig {

    @Value("${spring.kafka.bootstrap-servers}")
    private String bootstrapServers;

    @Value("${spring.kafka.properties.sasl.mechanism:SCRAM-SHA-256}")
    private String saslMechanism;

    @Value("${spring.kafka.properties.sasl.jaas.config}")
    private String jaasConfig;

    @Value("${spring.kafka.properties.security.protocol:SASL_SSL}")
    private String securityProtocol;

    @Value("${spring.kafka.ssl.trust-store-type:PEM}")
    private String trustStoreType;

    @Value("${KAFKA_CA_PEM:}")
    private String caPemFromEnv;

    @Value("${spring.kafka.ssl.trust-store-location:classpath:kafka-ca.pem}")
    private Resource trustStoreLocation;


    private String resolveCertificateContent() throws IOException {

        String certificate;

        // AWS Lambda environment variable
        if (caPemFromEnv != null && !caPemFromEnv.isBlank()) {

            certificate = caPemFromEnv.replace("\\n", "\n");

        } else {

            // Local development / packaged JAR fallback
            try (InputStream inputStream =
                         trustStoreLocation.getInputStream()) {

                certificate = new String(
                        inputStream.readAllBytes(),
                        StandardCharsets.UTF_8
                );
            }
        }

        certificate = certificate.trim();

        if (!certificate.contains("-----BEGIN CERTIFICATE-----")) {
            throw new IllegalStateException(
                    "Invalid Kafka CA certificate. PEM certificate is missing."
            );
        }

        return certificate;
    }


    @Bean
    @Primary
    public ProducerFactory<String, String> producerFactory()
            throws IOException {

        Map<String, Object> config = new HashMap<>();

        config.put(
                ProducerConfig.BOOTSTRAP_SERVERS_CONFIG,
                bootstrapServers
        );

        config.put(
                ProducerConfig.KEY_SERIALIZER_CLASS_CONFIG,
                StringSerializer.class
        );

        config.put(
                ProducerConfig.VALUE_SERIALIZER_CLASS_CONFIG,
                StringSerializer.class
        );

        config.put(
                "security.protocol",
                securityProtocol
        );

        config.put(
                SaslConfigs.SASL_MECHANISM,
                saslMechanism
        );

        config.put(
                SaslConfigs.SASL_JAAS_CONFIG,
                jaasConfig
        );

        // PEM SSL configuration
        config.put(
                SslConfigs.SSL_TRUSTSTORE_TYPE_CONFIG,
                trustStoreType
        );

        config.put(
                SslConfigs.SSL_TRUSTSTORE_CERTIFICATES_CONFIG,
                resolveCertificateContent()
        );

        config.put("enable.metrics.push", false);
        config.put(
                "ssl.truststore.type",
                "PEM"
        );

        config.put(
                "ssl.truststore.certificates",
                resolveCertificateContent()
        );

        return new DefaultKafkaProducerFactory<>(config);
    }


    @Bean
    @Primary
    public KafkaTemplate<String, String> kafkaTemplate(
            ProducerFactory<String, String> producerFactory) {

        return new KafkaTemplate<>(producerFactory);
    }
}
