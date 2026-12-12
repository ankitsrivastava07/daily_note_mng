
const {
    DynamoDBClient
} = require("@aws-sdk/client-dynamodb");

const {
    DynamoDBDocumentClient,
    PutCommand,
    GetCommand,
    DeleteCommand,
    QueryCommand
} = require("@aws-sdk/lib-dynamodb");

const {
    ApiGatewayManagementApiClient,
    PostToConnectionCommand
} = require("@aws-sdk/client-apigatewaymanagementapi");

const dynamoClient = new DynamoDBClient({});
const documentClient = DynamoDBDocumentClient.from(dynamoClient);

const TABLE_NAME = process.env.CONNECTIONS_TABLE || "dnm_video_call_connections";

let apiGatewayClient;

function getApiGatewayClient(event) {
    if (!apiGatewayClient) {
        const domainName = event.requestContext.domainName;
        const stage = event.requestContext.stage;

        apiGatewayClient = new ApiGatewayManagementApiClient({
            endpoint: `https://${domainName}/${stage}`
        });
    }

    return apiGatewayClient;
}

function logInfo(message, details = {}) {
    console.log(JSON.stringify({
        level: "INFO",
        message,
        details,
        timestamp: new Date().toISOString()
    }));
}

function getAuthenticatedUserId(event) {
    const authorizer = event.requestContext.authorizer;

    // JWT authorizer claims
    const claims = authorizer?.jwt?.claims || authorizer?.claims;

    return claims?.sub || claims?.username || null;
}

async function connect(event) {
    const connectionId = event.requestContext.connectionId;
    const userId = getAuthenticatedUserId(event);

    if (!userId) {
        logInfo("WebSocket connection rejected: missing authenticated user");
        return {
            statusCode: 401,
            body: "Unauthorized"
        };
    }

    const connectedAt = new Date().toISOString();

    await documentClient.send(new PutCommand({
        TableName: TABLE_NAME,
        Item: {
            connectionId,
            userId,
            connectedAt,
            ttl: Math.floor(Date.now() / 1000) + 86400
        }
    }));

    logInfo("Video WebSocket connected", {
        connectionId,
        userId
    });

    return {
        statusCode: 200,
        body: "Connected"
    };
}

async function disconnect(event) {
    const connectionId = event.requestContext.connectionId;

    await documentClient.send(new DeleteCommand({
        TableName: TABLE_NAME,
        Key: {
            connectionId
        }
    }));

    logInfo("Video WebSocket disconnected", {
        connectionId
    });

    return {
        statusCode: 200,
        body: "Disconnected"
    };
}

async function getConnection(connectionId) {
    const result = await documentClient.send(new GetCommand({
        TableName: TABLE_NAME,
        Key: {
            connectionId
        }
    }));

    return result.Item;
}

async function findUserConnection(userId) {
    const result = await documentClient.send(new QueryCommand({
        TableName: TABLE_NAME,
        IndexName: "userId-index",
        KeyConditionExpression: "userId = :userId",
        ExpressionAttributeValues: {
            ":userId": userId
        }
    }));

    return result.Items || [];
}

async function sendToConnection(event, connectionId, message) {
    const client = getApiGatewayClient(event);

    try {
        await client.send(new PostToConnectionCommand({
            ConnectionId: connectionId,
            Data: Buffer.from(JSON.stringify(message))
        }));

        logInfo("Video signaling message delivered", {
            connectionId,
            eventType: message.event
        });
    } catch (error) {
        if (error.name === "GoneException") {
            await documentClient.send(new DeleteCommand({
                TableName: TABLE_NAME,
                Key: {
                    connectionId
                }
            }));

            logInfo("Stale video connection removed", {
                connectionId
            });

            return;
        }

        throw error;
    }
}

async function signaling(event) {
    const connectionId = event.requestContext.connectionId;
    const sender = await getConnection(connectionId);

    if (!sender) {
        return {
            statusCode: 401,
            body: "Connection not registered"
        };
    }

    const body = JSON.parse(event.body || "{}");

    const allowedEvents = [
        "CALL_INITIATE",
        "CALL_ACCEPT",
        "CALL_REJECT",
        "OFFER",
        "ANSWER",
        "ICE_CANDIDATE",
        "CALL_END"
    ];

    if (!allowedEvents.includes(body.event)) {
        return {
            statusCode: 400,
            body: "Invalid signaling event"
        };
    }

    if (!body.receiverId || typeof body.receiverId !== "string") {
        return {
            statusCode: 400,
            body: "receiverId is required"
        };
    }

    if (body.receiverId === sender.userId) {
        return {
            statusCode: 400,
            body: "Cannot send a call event to yourself"
        };
    }

    if (body.event === "CALL_INITIATE" && !body.roomId) {
        return {
            statusCode: 400,
            body: "roomId is required"
        };
    }

    if (body.event === "CALL_INITIATE" && body.roomId.length > 128) {
        return {
            statusCode: 400,
            body: "Invalid roomId"
        };
    }

    const receiverConnections = await findUserConnection(body.receiverId);

    if (receiverConnections.length === 0) {
        return {
            statusCode: 404,
            body: "Receiver is not connected"
        };
    }

    const outgoingMessage = {
        event: body.event,
        senderId: sender.userId,
        roomId: body.roomId || null,
        callId: body.callId || null,
        payload: body.payload || null
    };

    for (const receiver of receiverConnections) {
        if (receiver.connectionId === connectionId) {
            continue;
        }

        await sendToConnection(
            event,
            receiver.connectionId,
            outgoingMessage
        );
    }

    logInfo("Video signaling event processed", {
        senderId: sender.userId,
        receiverId: body.receiverId,
        eventType: body.event
    });

    return {
        statusCode: 200,
        body: "Message delivered"
    };
}

exports.handler = async (event) => {
    const routeKey = event.requestContext.routeKey;
    const startedAt = Date.now();

    logInfo("Video signaling request received", {
        routeKey,
        connectionId: event.requestContext.connectionId
    });

    try {
        let response;

        switch (routeKey) {
            case "$connect":
                response = await connect(event);
                break;

            case "$disconnect":
                response = await disconnect(event);
                break;

            case "$default":
                response = await signaling(event);
                break;

            default:
                response = {
                    statusCode: 400,
                    body: "Unsupported route"
                };
        }

        logInfo("Video signaling request completed", {
            routeKey,
            statusCode: response.statusCode,
            elapsedMs: Date.now() - startedAt
        });

        return response;

    } catch (error) {
        logInfo("Video signaling request failed", {
            routeKey,
            errorName: error.name,
            errorMessage: error.message,
            elapsedMs: Date.now() - startedAt
        });

        return {
            statusCode: 500,
            body: "Internal server error"
        };
    }
};
