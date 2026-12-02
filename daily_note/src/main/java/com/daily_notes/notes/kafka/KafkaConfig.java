package com.daily_notes.notes.kafka;

import org.apache.kafka.clients.producer.ProducerConfig;
import org.apache.kafka.common.config.SaslConfigs;
import org.apache.kafka.common.config.SslConfigs;
import org.apache.kafka.common.serialization.StringSerializer;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.kafka.core.DefaultKafkaProducerFactory;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.core.ProducerFactory;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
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

    @Value("${spring.kafka.properties.security.protocol}")
    private String securityProtocol;

    @Value("${spring.kafka.ssl.trust-store-type:PEM}")
    private String trustStoreType;

    @Value("${spring.kafka.ssl.trust-store-location:classpath:kafka-ca.pem}")
    private Resource trustStoreLocation;
    private volatile String cachedTrustStorePath;

    private synchronized String resolveTrustStorePath() throws IOException {
        if (cachedTrustStorePath != null) {
            return cachedTrustStorePath;
        }
        try {
            cachedTrustStorePath = trustStoreLocation.getFile().getAbsolutePath();
            return cachedTrustStorePath;
        } catch (IOException ex) {
            try (InputStream in = trustStoreLocation.getInputStream()) {
                Path tempCert = Files.createTempFile("aiven-kafka-ca-", ".pem");
                tempCert.toFile().deleteOnExit();
                Files.copy(in, tempCert, StandardCopyOption.REPLACE_EXISTING);
                cachedTrustStorePath = tempCert.toAbsolutePath().toString();
                return cachedTrustStorePath;
            }
        }
    }

    @Bean
    @Primary
    public ProducerFactory<String, String> producerFactory() throws IOException {
        Map<String, Object> config = new HashMap<>();

        config.put(ProducerConfig.BOOTSTRAP_SERVERS_CONFIG, bootstrapServers);
        config.put(ProducerConfig.KEY_SERIALIZER_CLASS_CONFIG, StringSerializer.class);
        config.put(ProducerConfig.VALUE_SERIALIZER_CLASS_CONFIG, StringSerializer.class);

        config.put("security.protocol", securityProtocol);
        config.put(SaslConfigs.SASL_MECHANISM, saslMechanism);
        config.put(SaslConfigs.SASL_JAAS_CONFIG, jaasConfig);

        config.put(SslConfigs.SSL_TRUSTSTORE_TYPE_CONFIG, trustStoreType);
        config.put(SslConfigs.SSL_TRUSTSTORE_LOCATION_CONFIG, resolveTrustStorePath());
        config.put("enable.metrics.push", false);

        return new DefaultKafkaProducerFactory<>(config);
    }

    @Bean
    @Primary
    public KafkaTemplate<String, String> kafkaTemplate(ProducerFactory<String, String> producerFactory) {
        return new KafkaTemplate<>(producerFactory);
    }
}