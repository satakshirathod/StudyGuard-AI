import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { fetchSessionStats, getAlerts } from '../api/client.js';
import '../styles/report.css';

const ALERT_NAMES = {
  STUDENT_AWAY: 'Student away',
  LOOKING_AWAY: 'Looking away',
  DROWSINESS: 'Drowsiness detected',
  PHONE: 'Phone detected',
  TOO_CLOSE: 'Too close to screen',
  POOR_POSTURE: 'Poor posture',
  TAB_SWITCH: 'Left study tab',
};

// The backend stores times in UTC without a "Z", so we add it before parsing.
function toDate(iso) {
  if (!iso) return null;
  const hasZone = iso.endsWith('Z') || /[+-]\d\d:\d\d$/.test(iso);
  return new Date(hasZone ? iso : `${iso}Z`);
}

function fmtDateTime(iso) {
  const d = toDate(iso);
  if (!d || Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

function fmtTime(iso) {
  const d = toDate(iso);
  if (!d || Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function fmtDuration(seconds) {
  if (seconds == null) return 'Not available';
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h}h ${m}m ${r}s`;
  if (m > 0) return `${m}m ${r}s`;
  return `${r}s`;
}

function pretty(label) {
  const text = String(label).replace(/_/g, ' ').toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function focusLevel(avg) {
  if (avg == null) return { text: 'No data', cls: 'badge-unknown' };
  if (avg >= 80) return { text: 'High focus', cls: 'badge-ok' };
  if (avg >= 55) return { text: 'Medium focus', cls: 'badge-warn' };
  return { text: 'Low focus', cls: 'badge-crit' };
}

function Stat({ label, value, hint }) {
  return (
    <div className="rp-stat">
      <div className="rp-stat-label">{label}</div>
      <div className="rp-stat-value">{value}</div>
      {hint && <div className="rp-stat-hint">{hint}</div>}
    </div>
  );
}

function Bar({ label, percent, color }) {
  return (
    <div className="rp-bar-row">
      <div className="rp-bar-top">
        <span>{label}</span>
        <span>{percent.toFixed(0)}%</span>
      </div>
      <div className="rp-bar">
        <div className="rp-bar-fill" style={{ width: `${Math.min(percent, 100)}%`, background: color }} />
      </div>
    </div>
  );
}

export default function Report() {
  const { sessionId } = useParams();
  const [stats, setStats] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  // The browser uses the page title as the default PDF file name.
  useEffect(() => {
    const oldTitle = document.title;
    document.title = `StudyGuard Report - Session ${sessionId}`;
    return () => {
      document.title = oldTitle;
    };
  }, [sessionId]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    Promise.all([fetchSessionStats(sessionId), getAlerts({ sessionId, limit: 200 })])
      .then(([statsData, alertData]) => {
        if (!alive) return;
        setStats(statsData);
        setAlerts(Array.isArray(alertData) ? [...alertData].reverse() : []);
        setError(null);
      })
      .catch((err) => alive && setError(err.message || 'Could not load the report'))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [sessionId]);

  if (loading) {
    return (
      <div className="card">
        <div className="empty">
          <strong>Loading report…</strong>
        </div>
      </div>
    );
  }

  if (error || !stats) {
    return (
      <div className="card">
        <div className="empty">
          <strong>Report not available</strong>
          <p>{error || 'No data for this session.'}</p>
        </div>
      </div>
    );
  }

  const { session, focus, gaze_distribution: gaze, presence_distribution: presence, modules } = stats;
  const level = focusLevel(focus.avg);
  const totalFocusSeconds =
    focus.high_seconds + focus.medium_seconds + focus.low_seconds + focus.unknown_seconds;
  const pct = (v) => (totalFocusSeconds > 0 ? (v / totalFocusSeconds) * 100 : 0);

  const notAvailable = [];
  if (!modules.drowsiness) notAvailable.push('drowsiness');
  if (!modules.posture) notAvailable.push('posture');
  if (!modules.distance) notAvailable.push('screen distance');
  if (!modules.phone) notAvailable.push('phone detection');

  return (
    <div className="rp">
      <div className="card rp-header">
        <div>
          <div className="rp-title">Study Session Report</div>
          <div className="sub">
            {stats.student_name || 'Student'} · Session #{session.id} · {fmtDateTime(session.started_at)}
            {session.ended_at ? ` → ${fmtTime(session.ended_at)}` : ' (still running)'}
          </div>
        </div>
        <div className="rp-actions">
          <span className={`badge ${level.cls}`}>{level.text}</span>
          <Link to="/history" className="btn btn-ghost">
            Back
          </Link>
          <button className="btn btn-primary" onClick={() => window.print()}>
            Download PDF
          </button>
        </div>
      </div>

      <div className="rp-stats">
        <Stat label="Average focus" value={focus.avg != null ? `${focus.avg}%` : 'Not available'} hint={focus.min != null ? `min ${focus.min}% · max ${focus.max}%` : null} />
        <Stat label="Session length" value={fmtDuration(session.duration_seconds)} />
        <Stat label="Focused time" value={fmtDuration(focus.high_seconds)} />
        <Stat label="Distracted time" value={fmtDuration(focus.low_seconds)} />
        <Stat label="Drowsy time" value={fmtDuration(session.drowsy_seconds)} />
        <Stat label="Phone in view" value={fmtDuration(session.phone_seconds)} />
        <Stat label="Posture score" value={session.posture_score != null ? `${session.posture_score}/100` : 'Not available'} />
        <Stat label="Alerts" value={alerts.length} />
      </div>

      <div className="rp-two">
        <div className="card">
          <div className="card-title">Focus time breakdown</div>
          {totalFocusSeconds === 0 ? (
            <div className="sub">Not enough data was recorded.</div>
          ) : (
            <>
              <Bar label="High focus" percent={pct(focus.high_seconds)} color="var(--success)" />
              <Bar label="Medium focus" percent={pct(focus.medium_seconds)} color="var(--warning)" />
              <Bar label="Low focus" percent={pct(focus.low_seconds)} color="var(--danger)" />
              {focus.unknown_seconds > 0 && (
                <Bar label="Unknown" percent={pct(focus.unknown_seconds)} color="var(--unknown)" />
              )}
            </>
          )}
        </div>

        <div className="card">
          <div className="card-title">Where the student was looking</div>
          {Object.keys(gaze || {}).length === 0 ? (
            <div className="sub">No gaze data.</div>
          ) : (
            Object.entries(gaze)
              .sort((a, b) => b[1] - a[1])
              .map(([name, value]) => <Bar key={name} label={pretty(name)} percent={value} color="var(--accent)" />)
          )}
          <div className="card-title rp-sub-title">Presence</div>
          {Object.entries(presence || {}).map(([name, value]) => (
            <Bar key={name} label={pretty(name)} percent={value} color="var(--accent-2)" />
          ))}
        </div>
      </div>

      <div className="card">
        <div className="card-title">Alerts during this session ({alerts.length})</div>
        {alerts.length === 0 ? (
          <div className="sub">No alerts were raised. Great job staying focused!</div>
        ) : (
          <table className="rp-table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Type</th>
                <th>Message</th>
              </tr>
            </thead>
            <tbody>
              {alerts.map((a) => (
                <tr key={a.id}>
                  <td>{fmtTime(a.timestamp)}</td>
                  <td>{ALERT_NAMES[a.alert_type] ?? a.alert_type}</td>
                  <td>{a.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="rp-print-only">
        Generated by StudyGuard AI on{' '}
        {new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
      </div>

      {notAvailable.length > 0 && (
        <div className="sub rp-note">
          Not recorded in this session: {notAvailable.join(', ')}.
        </div>
      )}
    </div>
  );
}