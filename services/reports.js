/**
 * Auto-generates daily sales reports with profit, prospects & competition analysis
 */
const db = require('../db/schema');

function generateDailyReport(date) {
  const reportDate = date || new Date().toISOString().split('T')[0];

  // Sales for the day
  const sales = db.prepare(`
    SELECT
      COUNT(*) as total_sales,
      COALESCE(SUM(p.amount_ugx), 0) as total_revenue,
      COALESCE(SUM(b.wholesale_cost_ugx), 0) as total_cost,
      COUNT(DISTINCT p.user_id) as active_users
    FROM purchases p
    JOIN bundles b ON p.bundle_id = b.id
    WHERE DATE(p.created_at) = ? AND p.payment_status = 'completed'
  `).get(reportDate);

  // New users
  const newUsers = db.prepare(`
    SELECT COUNT(*) as count FROM users WHERE DATE(created_at) = ?
  `).get(reportDate).count;

  // Bundle breakdown
  const bundleBreakdown = db.prepare(`
    SELECT b.name, COUNT(*) as count, SUM(p.amount_ugx) as revenue
    FROM purchases p JOIN bundles b ON p.bundle_id = b.id
    WHERE DATE(p.created_at) = ? AND p.payment_status = 'completed'
    GROUP BY b.id ORDER BY count DESC
  `).all(reportDate);

  // Network breakdown
  const networkBreakdown = db.prepare(`
    SELECT network, COUNT(*) as count, SUM(amount_ugx) as revenue
    FROM purchases
    WHERE DATE(created_at) = ? AND payment_status = 'completed'
    GROUP BY network
  `).all(reportDate);

  const profit = (sales.total_revenue || 0) - (sales.total_cost || 0);
  const marginPct = sales.total_revenue > 0
    ? ((profit / sales.total_revenue) * 100).toFixed(1)
    : 0;

  const report = {
    report_date: reportDate,
    total_sales: sales.total_sales,
    total_revenue_ugx: sales.total_revenue,
    total_cost_ugx: sales.total_cost,
    profit_ugx: profit,
    margin_percent: marginPct,
    new_users: newUsers,
    active_users: sales.active_users,
    bundle_breakdown: JSON.stringify(bundleBreakdown),
    network_breakdown: JSON.stringify(networkBreakdown),
    insights: generateInsights(sales, profit, marginPct, bundleBreakdown, newUsers),
  };

  // Save to DB
  db.prepare(`
    INSERT OR REPLACE INTO daily_reports
      (report_date, total_sales, total_revenue_ugx, total_cost_ugx, profit_ugx,
       new_users, active_users, bundle_breakdown, network_breakdown)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    report.report_date, report.total_sales, report.total_revenue_ugx,
    report.total_cost_ugx, report.profit_ugx, report.new_users,
    report.active_users, report.bundle_breakdown, report.network_breakdown
  );

  return report;
}

function generateInsights(sales, profit, marginPct, bundleBreakdown, newUsers) {
  const insights = {
    summary: '',
    prospects: [],
    challenges: [],
    competition: [],
    recommendations: [],
  };

  // Summary
  const revenue = sales.total_revenue || 0;
  insights.summary = `Today: ${sales.total_sales} sales | UGX ${revenue.toLocaleString()} revenue | UGX ${profit.toLocaleString()} profit (${marginPct}% margin) | ${newUsers} new users`;

  // Prospects
  insights.prospects = [
    'TikTok bundles are the fastest-growing segment in Uganda — keep promoting the TikTok 24H package.',
    'Night bundles (10PM–6AM) target students and late workers — ideal for Kampala suburbs.',
    'Weekly bundles have highest profit margins — push promotions on Fridays.',
    'Boda-boda riders use mobile data heavily for Google Maps and WhatsApp — target this segment.',
    'University students (Makerere, Kyambogo, UCU) are high-value bulk buyers — target campuses.',
  ];

  // Challenges
  insights.challenges = [
    'MTN and Airtel run frequent promotions that compress reseller margins — monitor weekly.',
    'Load-shedding in some areas reduces mobile usage — diversify to hotspot bundles.',
    'Customer churn is high if service/speed is inconsistent — maintain QoS.',
    'Regulatory: UCC requires ISP/data reseller licensing — ensure compliance.',
  ];

  // Competition
  insights.competition = [
    'MTN Uganda: Direct bundles from UGX 500 (100MB). Weakness: complex purchase steps.',
    'Airtel Uganda: Affordable night bundles. Weakness: network instability in some areas.',
    'Smile Uganda: Fixed broadband reseller. Weakness: higher prices.',
    'Katono advantage: Simpler purchase (few steps), TikTok optimized, 24H unlimited focus.',
  ];

  // Recommendations
  if (sales.total_sales < 10) {
    insights.recommendations.push('Low sales today — push a social media promotion or offer a flash discount.');
  }
  if (marginPct < 30) {
    insights.recommendations.push('Margin below 30% — review wholesale pricing with MTN/Airtel Business.');
  }
  if (newUsers === 0) {
    insights.recommendations.push('No new users today — run a refer-a-friend campaign (bonus 500MB per referral).');
  }
  if (bundleBreakdown.length > 0 && bundleBreakdown[0].name.includes('TikTok')) {
    insights.recommendations.push('TikTok bundle is top seller — add a TikTok LIVE optimized tier at UGX 3,000.');
  }
  insights.recommendations.push('Post 2 TikTok videos this week showing speed tests of Katono bundles.');

  return insights;
}

function getWeeklySummary() {
  return db.prepare(`
    SELECT
      report_date,
      total_sales,
      total_revenue_ugx,
      profit_ugx,
      new_users
    FROM daily_reports
    WHERE report_date >= DATE('now', '-7 days')
    ORDER BY report_date DESC
  `).all();
}

function getMonthlySummary() {
  return db.prepare(`
    SELECT
      strftime('%Y-%m', report_date) as month,
      SUM(total_sales) as total_sales,
      SUM(total_revenue_ugx) as total_revenue,
      SUM(profit_ugx) as total_profit,
      SUM(new_users) as new_users
    FROM daily_reports
    GROUP BY month ORDER BY month DESC LIMIT 12
  `).all();
}

module.exports = { generateDailyReport, getWeeklySummary, getMonthlySummary };
