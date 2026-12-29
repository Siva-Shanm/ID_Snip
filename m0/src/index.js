import { $, mode } from './common.js';
$('device').value = localStorage.getItem('m0-device') ?? '';
$('device').oninput = (e) => localStorage.setItem('m0-device', e.target.value);
$('previous').textContent = `Running as: ${mode()}`;
