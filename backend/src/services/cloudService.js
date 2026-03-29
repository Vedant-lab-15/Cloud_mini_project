const pool = require('../config/db');

/**
 * Cloud Service Abstraction Layer
 * Switches between SIMULATION mode (local DB) and LIVE mode (real AWS SDK).
 * Toggle via CLOUD_SIMULATION=true/false in .env
 */
class CloudService {
  constructor() {
    this.simulationMode = process.env.CLOUD_SIMULATION !== 'false';
    this.region = process.env.AWS_REGION || 'us-east-1';
    console.log(`[CloudService] Running in ${this.simulationMode ? 'SIMULATION' : 'LIVE AWS'} mode (region: ${this.region})`);
  }

  // --- CloudWatch Metrics ---
  async sendMetric(metricName, value, unit = 'Count') {
    const metric = {
      name: metricName,
      value,
      unit,
      timestamp: new Date().toISOString(),
      namespace: 'LogMonitor',
      region: this.region,
    };

    if (this.simulationMode) {
      console.log(`[SIMULATED CloudWatch] ${metricName} = ${value} ${unit}`);
      try {
        await pool.query(
          'INSERT INTO cloud_metrics (metric_name, metric_value, unit, timestamp, metadata) VALUES ($1, $2, $3, $4, $5)',
          [metricName, value, unit, metric.timestamp, JSON.stringify({ namespace: 'LogMonitor', region: this.region })]
        );
      } catch (err) {
        console.error('Failed to save simulated metric:', err.message);
      }
    } else {
      // Live AWS: uncomment when AWS SDK is configured
      // const { CloudWatchClient, PutMetricDataCommand } = require('@aws-sdk/client-cloudwatch');
      // const cw = new CloudWatchClient({ region: this.region });
      // await cw.send(new PutMetricDataCommand({ Namespace: 'LogMonitor', MetricData: [{ MetricName: metricName, Value: value, Unit: unit }] }));
    }

    return metric;
  }

  // --- SNS Alerts ---
  async sendAlert(alert, matchedLogs) {
    const alertData = {
      alert_name: alert.name,
      severity: alert.severity,
      threshold: alert.threshold,
      matched_count: matchedLogs.length,
      sample_logs: matchedLogs.slice(0, 5),
      timestamp: new Date().toISOString(),
      channels: alert.notification_channels || ['email'],
      mode: this.simulationMode ? 'simulated' : 'live',
    };

    if (this.simulationMode) {
      console.log(`[SIMULATED SNS] Alert: "${alert.name}" (${alert.severity}) — ${matchedLogs.length} matches`);
      console.log(`[SIMULATED SNS] Would notify: ${process.env.ALERT_EMAIL || 'admin@logmonitor.com'}`);
      try {
        await pool.query(
          'INSERT INTO cloud_alerts (alert_name, severity, matched_count, alert_data, timestamp) VALUES ($1, $2, $3, $4, $5)',
          [alertData.alert_name, alertData.severity, alertData.matched_count, JSON.stringify(alertData), alertData.timestamp]
        );
      } catch (err) {
        console.error('Failed to save simulated alert:', err.message);
      }
    } else {
      // Live AWS SNS
      // const { SNSClient, PublishCommand } = require('@aws-sdk/client-sns');
      // const sns = new SNSClient({ region: this.region });
      // await sns.send(new PublishCommand({ TopicArn: process.env.SNS_TOPIC_ARN, Subject: `[${alert.severity.toUpperCase()}] ${alert.name}`, Message: JSON.stringify(alertData, null, 2) }));
    }

    return alertData;
  }

  // --- Lambda Invocation ---
  async invokeLambda(functionName, payload) {
    if (this.simulationMode) {
      console.log(`[SIMULATED Lambda] Invoking: ${functionName}`);
      return { statusCode: 200, body: JSON.stringify({ simulated: true, function: functionName }) };
    }
    // Live: const { LambdaClient, InvokeCommand } = require('@aws-sdk/client-lambda');
  }

  // --- S3 Archive ---
  async archiveToS3(logs, archiveName) {
    if (this.simulationMode) {
      const fs = require('fs');
      const dir = './archives';
      if (!fs.existsSync(dir)) fs.mkdirSync(dir);
      const path = `${dir}/${archiveName}.json`;
      fs.writeFileSync(path, JSON.stringify(logs, null, 2));
      console.log(`[SIMULATED S3] Archived ${logs.length} logs → ${path}`);
      return { success: true, path, bucket: 'logmonitor-archive-simulated' };
    }
    // Live: const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
  }

  // --- Simulation Stats (for dashboard) ---
  async getSimulationStats() {
    try {
      const [metrics, alerts] = await Promise.all([
        pool.query('SELECT COUNT(*) as count FROM cloud_metrics'),
        pool.query('SELECT COUNT(*) as count FROM cloud_alerts'),
      ]);
      const recentMetrics = await pool.query(
        'SELECT * FROM cloud_metrics ORDER BY timestamp DESC LIMIT 12'
      );
      const recentAlerts = await pool.query(
        'SELECT * FROM cloud_alerts ORDER BY timestamp DESC LIMIT 10'
      );
      return {
        mode: this.simulationMode ? 'simulation' : 'live',
        region: this.region,
        metrics_count: parseInt(metrics.rows[0].count),
        alerts_count: parseInt(alerts.rows[0].count),
        recent_metrics: recentMetrics.rows,
        recent_alerts: recentAlerts.rows,
      };
    } catch {
      return { mode: 'simulation', region: this.region, metrics_count: 0, alerts_count: 0, recent_metrics: [], recent_alerts: [] };
    }
  }
}

module.exports = new CloudService();
