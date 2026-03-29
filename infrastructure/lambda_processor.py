import json
import boto3
import os
from datetime import datetime

cloudwatch_logs = boto3.client('logs')
sns = boto3.client('sns')

LOG_GROUP = '/logmonitor/app'
ERROR_THRESHOLD = int(os.environ.get('ERROR_THRESHOLD', 5))
SNS_TOPIC_ARN = os.environ.get('SNS_TOPIC_ARN')

def lambda_handler(event, context):
    body = event.get('body', '{}')
    if isinstance(body, str):
        log_data = json.loads(body)
    else:
        log_data = body

    # Ensure log group and stream exist
    service = log_data.get('service', 'default')
    try:
        cloudwatch_logs.create_log_group(logGroupName=LOG_GROUP)
    except cloudwatch_logs.exceptions.ResourceAlreadyExistsException:
        pass
    try:
        cloudwatch_logs.create_log_stream(logGroupName=LOG_GROUP, logStreamName=service)
    except cloudwatch_logs.exceptions.ResourceAlreadyExistsException:
        pass

    # Write to CloudWatch
    cloudwatch_logs.put_log_events(
        logGroupName=LOG_GROUP,
        logStreamName=service,
        logEvents=[{
            'timestamp': int(datetime.now().timestamp() * 1000),
            'message': json.dumps(log_data)
        }]
    )

    # Alert on ERROR
    if log_data.get('level') == 'ERROR' and SNS_TOPIC_ARN:
        sns.publish(
            TopicArn=SNS_TOPIC_ARN,
            Subject=f"[ERROR] {log_data.get('service', 'unknown')}: {log_data.get('message', '')[:80]}",
            Message=json.dumps(log_data, indent=2)
        )

    return {
        'statusCode': 200,
        'headers': {'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*'},
        'body': json.dumps({'id': context.aws_request_id, 'message': 'Log ingested'})
    }
