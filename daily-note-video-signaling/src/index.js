const { randomUUID } = require("crypto");

const {
    DynamoDBClient
} = require("@aws-sdk/client-dynamodb");

const {
    DynamoDBDocumentClient,
    PutCommand,
    GetCommand,
    DeleteCommand,
    QueryCommand,
    UpdateCommand
} = require("@aws-sdk/lib-dynamodb");

const {
    ApiGatewayManagementApiClient,
    PostToConnectionCommand
} = require("@aws-sdk/client-apigatewaymanagementapi");

const dynamoClient = new DynamoDBClient({});

const dynamoDB = DynamoDBDocumentClient.from(dynamoClient);

const TABLE_NAME =
    process.env.CONNECTIONS_TABLE || "dnm_video_call_connections";

const VIDEO_WS_URL =
    "wss://0fr7wdj3kj.execute-api.ap-south-1.amazonaws.com/prod";

function logInfo(message, data = {}) {
    console.log(JSON.stringify({
        level: "INFO",
        message,
        ...data,
        timestamp: new Date().toISOString()
    }));
}

function getManagementClient(event) {
    const domainName = event.requestContext.domainName;
    const stage = event.requestContext.stage;

    return new ApiGatewayManagementApiClient({
        endpoint: `https://${domainName}/${stage}`
    });
}

async function getConnection(connectionId) {
    const result = await dynamoDB.send(
        new GetCommand({
            TableName: TABLE_NAME,
            Key: { connectionId }
        })
    );

    return result.Item;
}

async function findUserConnections(userId) {
    const result = await dynamoDB.send(
        new QueryCommand({
            TableName: TABLE_NAME,
            IndexName: "userId-index",
            KeyConditionExpression: "userId = :userId",
            ExpressionAttributeValues: {
                ":userId": userId
            }
        })
    );

    return result.Items || [];
}

async function sendMessage(event, connectionId, message) {
    const client = getManagementClient(event);

    try {
        await client.send(
            new PostToConnectionCommand({
                ConnectionId: connectionId,
                Data: Buffer.from(JSON.stringify(message))
            })
        );

        logInfo("WebSocket message sent", { connectionId });

    } catch (error) {
        if (error.name === "GoneException") {
            logInfo("Removing stale connection", { connectionId });

            await dynamoDB.send(
                new DeleteCommand({
                    TableName: TABLE_NAME,
                    Key: { connectionId }
                })
            );

            return;
        }

        throw error;
    }
}

async function connect(event) {
    const connectionId = event.requestContext.connectionId;
    const userId = `guest-${randomUUID()}`;

    const ttl = Math.floor(Date.now() / 1000) + 86400;

    await dynamoDB.send(
        new PutCommand({
            TableName: TABLE_NAME,
            Item: {
                connectionId,
                userId,
                connectedAt: new Date().toISOString(),
                ttl
            }
        })
    );

    logInfo("Guest connected", { connectionId, userId });

    return {
        statusCode: 200,
        body: "Connected"
    };
}

async function disconnect(event) {
    const connectionId = event.requestContext.connectionId;

    const connection = await getConnection(connectionId);

    if (connection && connection.peerConnectionId) {
        await dynamoDB.send(
            new UpdateCommand({
                TableName: TABLE_NAME,
                Key: {
                    connectionId: connection.peerConnectionId
                },
                UpdateExpression: "REMOVE callId, peerConnectionId"
            })
        );
    }

    await dynamoDB.send(
        new DeleteCommand({
            TableName: TABLE_NAME,
            Key: { connectionId }
        })
    );

    logInfo("Guest disconnected", { connectionId });

    return {
        statusCode: 200,
        body: "Disconnected"
    };
}

async function clearCall(connectionId, peerConnectionId) {
    const connectionIds = [connectionId, peerConnectionId];

    for (const id of connectionIds) {
        if (!id) {
            continue;
        }

        await dynamoDB.send(
            new UpdateCommand({
                TableName: TABLE_NAME,
                Key: { connectionId: id },
                UpdateExpression: "REMOVE callId, peerConnectionId"
            })
        );
    }

    logInfo("Call connections cleared", {
        connectionId,
        peerConnectionId
    });
}

async function handleSignaling(event, body) {
    const connectionId = event.requestContext.connectionId;

    const sender = await getConnection(connectionId);

    if (!sender) {
        return {
            statusCode: 404,
            body: "Connection not found"
        };
    }

    const action = body.action;

    // Client sends REGISTER after WebSocket opens.
    if (action === "REGISTER") {
        await sendMessage(event, connectionId, {
            event: "CONNECTED",
            userId: sender.userId
        });

        return {
            statusCode: 200,
            body: "Registered"
        };
    }

    const allowedActions = [
        "CALL_INITIATE",
        "CALL_ACCEPT",
        "CALL_REJECT",
        "OFFER",
        "ANSWER",
        "ICE_CANDIDATE",
        "CALL_END"
    ];

    if (!allowedActions.includes(action)) {
        return {
            statusCode: 400,
            body: "Invalid action"
        };
    }

    // Initiate a new call.
    if (action === "CALL_INITIATE") {
        if (!body.receiverId) {
            return {
                statusCode: 400,
                body: "receiverId is required"
            };
        }

        if (body.receiverId === sender.userId) {
            return {
                statusCode: 400,
                body: "Cannot call yourself"
            };
        }

        if (sender.callId) {
            return {
                statusCode: 409,
                body: "You are already in a call"
            };
        }

        const receiverConnections =
            await findUserConnections(body.receiverId);

        const receiver = receiverConnections.find(
            item => item.connectionId !== connectionId && !item.callId
        );

        if (!receiver) {
            return {
                statusCode: 404,
                body: "Receiver is not available"
            };
        }

        const callId = randomUUID();

        await dynamoDB.send(
            new UpdateCommand({
                TableName: TABLE_NAME,
                Key: { connectionId },
                UpdateExpression:
                    "SET callId = :callId, peerConnectionId = :peerId",
                ExpressionAttributeValues: {
                    ":callId": callId,
                    ":peerId": receiver.connectionId
                }
            })
        );

        await dynamoDB.send(
            new UpdateCommand({
                TableName: TABLE_NAME,
                Key: {
                    connectionId: receiver.connectionId
                },
                UpdateExpression:
                    "SET callId = :callId, peerConnectionId = :peerId",
                ExpressionAttributeValues: {
                    ":callId": callId,
                    ":peerId": connectionId
                }
            })
        );

        await sendMessage(event, receiver.connectionId, {
            event: "INCOMING_CALL",
            callId,
            senderId: sender.userId,
            senderConnectionId: connectionId,
            payload: body.payload || null
        });

        logInfo("Call initiated", {
            callId,
            senderId: sender.userId,
            receiverId: body.receiverId
        });

        return {
            statusCode: 200,
            body: "Call initiated"
        };
    }

    if (!sender.callId || !sender.peerConnectionId) {
        return {
            statusCode: 400,
            body: "No active call"
        };
    }

    if (body.callId !== sender.callId) {
        return {
            statusCode: 403,
            body: "Invalid callId"
        };
    }

    const peerConnectionId = sender.peerConnectionId;

    const peer = await getConnection(peerConnectionId);

    if (!peer) {
        await clearCall(connectionId, peerConnectionId);

        return {
            statusCode: 404,
            body: "Peer connection not found"
        };
    }

    const outgoingMessage = {
        event: action,
        callId: sender.callId,
        senderId: sender.userId,
        payload: body.payload || null
    };

    await sendMessage(event, peerConnectionId, outgoingMessage);

    logInfo("Signaling event forwarded", {
        action,
        callId: sender.callId,
        senderId: sender.userId
    });

    if (action === "CALL_REJECT" || action === "CALL_END") {
        await clearCall(connectionId, peerConnectionId);
    }

    return {
        statusCode: 200,
        body: "Message sent"
    };
}

exports.handler = async (event) => {
    const routeKey = event.requestContext.routeKey;
    const connectionId = event.requestContext.connectionId;

    logInfo("WebSocket event received", {
        routeKey,
        connectionId
    });

    try {
        if (routeKey === "$connect") {
            return await connect(event);
        }

        if (routeKey === "$disconnect") {
            return await disconnect(event);
        }

        if (routeKey === "$default") {
            const body = JSON.parse(event.body || "{}");
            return await handleSignaling(event, body);
        }

        return {
            statusCode: 400,
            body: "Unsupported route"
        };

    } catch (error) {
        logInfo("WebSocket handler failed", {
            routeKey,
            connectionId,
            errorMessage: error.message
        });

        return {
            statusCode: 500,
            body: "Internal server error"
        };
    }
};