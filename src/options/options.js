import { THEMES, getTheme } from '../themes.js';
import { resolveCompanion } from '../utils/buddies.js';
import { playCompanionAudio } from '../utils/audio.js';
import { getSettings, saveSettings } from '../utils/storage.js';
import { exportSettingsJson, importSettingsJson } from '../utils/backup.js';
import { applyPopupTheme } from '../popup/popup-helpers.js';
import { normalizeDomain } from '../utils/frame-utils.js';

const MAX_BACKUP_BYTES = 512 * 1024;

document.addEventListener('DOMContentLoaded', async () => {
  const selectAutoMode = document.getElementById('select-auto-mode');
  const scheduleFields = document.getElementById('schedule-fields');
  const inputStart = document.getElementById('input-schedule-start');
  const inputEnd = document.getElementById('input-schedule-end');
  const ruleForm = document.getElementById('rule-form');
  const inputRuleHost = document.getElementById('input-rule-host');
  const selectRuleTheme = document.getElementById('select-rule-theme');
  const inputRuleMediaDim = document.getElementById('input-rule-mediadim');
  const rulesList = document.getElementById('rules-list');
  const btnExport = document.getElementById('btn-export');
  const inputImport = document.getElementById('input-import');
  const inputVolume = document.getElementById('input-companion-volume');
  const valVolume = document.getElementById('val-companion-volume');
  const btnPreviewVoice = document.getElementById('btn-preview-voice');
  const btnResetCoords = document.getElementById('btn-reset-coords');
  const inputStudyEnabled = document.getElementById('input-study-enabled');
  const inputStudyMinutes = document.getElementById('input-study-minutes');
  const inputBreakMinutes = document.getElementById('input-break-minutes');
  const statusMsg = document.getElementById('status-msg');

  let current = await getSettings();
  applyPopupTheme(getTheme(current.themeId));

  const defaultOpt = document.createElement('option');
  defaultOpt.value = '';
  defaultOpt.textContent = 'Keep global theme';
  selectRuleTheme.appendChild(defaultOpt);
  for (const theme of Object.values(THEMES)) {
    const opt = document.createElement('option');
    opt.value = theme.id;
    opt.textContent = theme.name;
    selectRuleTheme.appendChild(opt);
  }

  const showStatus = (msg) => {
    statusMsg.textContent = msg;
  };

  const renderRules = () => {
    rulesList.replaceChildren();
    const entries = Object.entries(current.siteRules ?? {});
    if (entries.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'rule-meta';
      empty.textContent = 'No per-site overrides saved yet.';
      rulesList.appendChild(empty);
      return;
    }
    for (const [host, rule] of entries) {
      const li = document.createElement('li');
      li.className = 'rule-item';

      const info = document.createElement('div');
      const strong = document.createElement('strong');
      strong.textContent = host;
      const meta = document.createElement('span');
      meta.className = 'rule-meta';
      const parts = [];
      if (rule.themeId) parts.push(`Theme: ${getTheme(rule.themeId).name}`);
      if (typeof rule.mediaDim === 'number') parts.push(`Media Dim: ${rule.mediaDim}%`);
      meta.textContent = parts.length ? `  ${parts.join(' · ')}` : '';
      info.append(strong, meta);

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'btn-remove';
      removeBtn.textContent = 'Remove';
      removeBtn.addEventListener('click', async () => {
        const nextRules = { ...(current.siteRules ?? {}) };
        delete nextRules[host];
        current = await saveSettings({ siteRules: nextRules });
        renderRules();
        showStatus(`Removed rule for ${host}.`);
      });

      li.append(info, removeBtn);
      rulesList.appendChild(li);
    }
  };

  const syncUI = () => {
    selectAutoMode.value = current.autoMode || 'manual';
    scheduleFields.hidden = selectAutoMode.value !== 'schedule';
    inputStart.value = current.scheduleStart || '20:00';
    inputEnd.value = current.scheduleEnd || '07:00';
    inputVolume.value = String(current.companionVolume ?? 85);
    valVolume.textContent = `${current.companionVolume ?? 85}%`;
    inputStudyEnabled.checked = Boolean(current.studyTimerEnabled);
    inputStudyMinutes.value = String(current.studyMinutes ?? 25);
    inputBreakMinutes.value = String(current.breakMinutes ?? 5);
    renderRules();
  };

  syncUI();

  selectAutoMode.addEventListener('change', async () => {
    current = await saveSettings({ autoMode: selectAutoMode.value });
    syncUI();
    showStatus('Auto Mode updated.');
  });

  const saveSchedule = async () => {
    current = await saveSettings({
      scheduleStart: inputStart.value || '20:00',
      scheduleEnd: inputEnd.value || '07:00',
    });
    showStatus('Schedule saved.');
  };
  inputStart.addEventListener('change', saveSchedule);
  inputEnd.addEventListener('change', saveSchedule);

  ruleForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const rawHost = inputRuleHost.value.trim();
    let host = normalizeDomain(rawHost);
    if (rawHost.includes('://')) {
      try {
        const parsed = new URL(rawHost);
        const h = normalizeDomain(parsed.hostname);
        host = parsed.port ? `${h}:${parsed.port}` : h;
      } catch {
        host = '';
      }
    }
    if (!host) return;
    const rule = {};
    if (selectRuleTheme.value) rule.themeId = selectRuleTheme.value;
    if (inputRuleMediaDim.value !== '') {
      const dim = Number(inputRuleMediaDim.value);
      if (Number.isFinite(dim)) rule.mediaDim = Math.min(100, Math.max(50, dim));
    }
    if (Object.keys(rule).length === 0) {
      showStatus('Pick a theme or Media Dim value for this rule.');
      return;
    }
    current = await saveSettings({ siteRules: { ...(current.siteRules ?? {}), [host]: rule } });
    ruleForm.reset();
    renderRules();
    showStatus(`Saved rule for ${host}.`);
  });

  inputVolume.addEventListener('input', () => {
    valVolume.textContent = `${inputVolume.value}%`;
  });
  inputVolume.addEventListener('change', async () => {
    current = await saveSettings({ companionVolume: Number(inputVolume.value) });
    showStatus(`Volume set to ${current.companionVolume}%.`);
  });
  btnPreviewVoice.addEventListener('click', () => {
    const buddy = resolveCompanion(current.companionId, current.themeId) ?? resolveCompanion('miku', current.themeId);
    playCompanionAudio(buddy, 0, true, { volume: Number(inputVolume.value) });
    showStatus('Playing voice preview.');
  });
  btnResetCoords.addEventListener('click', async () => {
    current = await saveSettings({ companionCoords: null });
    showStatus('Companion position reset to default corner.');
  });
  const saveStudy = async () => {
    current = await saveSettings({
      studyTimerEnabled: inputStudyEnabled.checked,
      studyMinutes: Number(inputStudyMinutes.value) || 25,
      breakMinutes: Number(inputBreakMinutes.value) || 5,
    });
    inputStudyMinutes.value = String(current.studyMinutes ?? 25);
    inputBreakMinutes.value = String(current.breakMinutes ?? 5);
    showStatus(current.studyTimerEnabled ? `Study timer active (${current.studyMinutes} min).` : 'Study timer paused.');
  };
  inputStudyEnabled.addEventListener('change', saveStudy);
  inputStudyMinutes.addEventListener('change', saveStudy);
  inputBreakMinutes.addEventListener('change', saveStudy);

  btnExport.addEventListener('click', () => {
    const blob = new Blob([exportSettingsJson(current)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'midnight-settings.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showStatus('Exported midnight-settings.json.');
  });

  inputImport.addEventListener('change', async () => {
    const file = inputImport.files?.[0];
    if (!file) return;
    if (file.size > MAX_BACKUP_BYTES) {
      showStatus('Import failed: Backup file exceeds 512 KB limit.');
      inputImport.value = '';
      return;
    }
    try {
      const imported = importSettingsJson(await file.text());
      current = await saveSettings(imported);
      applyPopupTheme(getTheme(current.themeId));
      syncUI();
      showStatus('Settings imported successfully.');
    } catch (err) {
      showStatus(`Import failed: ${err.message}`);
    } finally {
      inputImport.value = '';
    }
  });
});
