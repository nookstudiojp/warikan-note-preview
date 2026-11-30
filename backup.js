'use strict';

const backupFormat = 'warikan-note-backup';

function parseBackup(source) {
  const invalid = () => new Error('ワリカンノートのバックアップ形式と一致しません。');
  let data;
  try {
    data = JSON.parse(source);
  } catch {
    throw new Error('JSONを読み込めません。ファイルが壊れていないか確認してください。');
  }

  const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const text = value => typeof value === 'string' && value.length > 0;
  const uniqueIds = list => Array.isArray(list) &&
    list.every(item => record(item) && text(item.id)) &&
    new Set(list.map(item => item.id)).size === list.length;

  if (data?.format !== backupFormat || data.version !== 1 || !uniqueIds(data.groups) ||
      !Array.isArray(data.history) || !record(data.features) ||
      Object.entries(data.features).some(([key, value]) =>
        !Object.hasOwn(featureLabels, key) || typeof value !== 'boolean')) throw invalid();

  for (const group of data.groups) {
    if (!text(group.name) || !uniqueIds(group.members) || !uniqueIds(group.payments) ||
        group.members.some(member => !text(member.name)) ||
        !roundingUnits.includes(group.rounding ?? 1) ||
        (group.paidTransfers != null &&
          (!Array.isArray(group.paidTransfers) || !group.paidTransfers.every(text)))) throw invalid();

    const members = new Set(group.members.map(member => member.id));
    for (const payment of group.payments) {
      if (!text(payment.name) || !members.has(payment.payer) ||
          !Array.isArray(payment.participants) || !payment.participants.length ||
          payment.participants.some(id => !members.has(id)) ||
          new Set(payment.participants).size !== payment.participants.length ||
          (payment.registeredDate != null && typeof payment.registeredDate !== 'string') ||
          (payment.weights != null && (!record(payment.weights) ||
            Object.values(payment.weights).some(weight => !weightUnits.includes(weight))))) throw invalid();
    }

    try {
      calculate(group, group.rounding);
    } catch {
      throw invalid();
    }
  }

  if (data.history.some(entry => !record(entry) || !text(entry.group) ||
      typeof entry.message !== 'string' || !text(entry.at) || !Number.isFinite(Date.parse(entry.at)) ||
      (entry.people != null && (!Array.isArray(entry.people) ||
        entry.people.some(person => !record(person) || !text(person.name)))))) throw invalid();

  return data;
}

function downloadBackup() {
  if (!groups) throw new Error('保存データを開けないため、書き出せません。');
  const settings = Object.fromEntries(Object.keys(featureLabels).map(key => [key, enabled(key)]));
  const json = JSON.stringify({ format: backupFormat, version: 1, groups, history, features: settings }, null, 2);
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'warikan-note-backup-' + localDate(new Date()).replaceAll('-', '') + '.json';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function restoreBackup(data) {
  const previousSettings = localStorage.getItem(settingsKey);
  let settingsWritten = false;
  try {
    localStorage.setItem(settingsKey, JSON.stringify(data.features));
    settingsWritten = true;
    saveGroups(data.groups, data.history);
  } catch {
    if (settingsWritten) {
      if (previousSettings === null) localStorage.removeItem(settingsKey);
      else localStorage.setItem(settingsKey, previousSettings);
    }
    throw new Error('バックアップを保存できませんでした。空き容量を確認してください。');
  }
  features = data.features;
  groupId = null;
  view = 'groups';
  editor.close();
  render(true);
  notify('バックアップを読み込みました。');
}

function bindBackupControls() {
  fields.querySelector('#backup-export').addEventListener('click', () => {
    try {
      downloadBackup();
    } catch (error) {
      formError.textContent = error.message;
      formError.hidden = false;
    }
  });

  fields.querySelector('#backup-import').addEventListener('change', async event => {
    const input = event.currentTarget;
    const file = input.files[0];
    if (!file) return;
    input.disabled = true;
    formError.hidden = true;
    try {
      const data = parseBackup(await file.text());
      if (!input.isConnected || !editor.open) return;
      if (window.confirm('現在のデータは上書きされます。バックアップを読み込みますか？')) restoreBackup(data);
    } catch (error) {
      if (input.isConnected && editor.open) {
        formError.textContent = error.message || 'ファイルを読み込めませんでした。';
        formError.hidden = false;
      }
    } finally {
      input.value = '';
      input.disabled = false;
    }
  });
}
