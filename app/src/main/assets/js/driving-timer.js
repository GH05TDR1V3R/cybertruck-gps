/**
 * CyberTruck GPS - driving-time assistant.
 * Counts continuous driving time from real GPS speed and reminds the driver
 * about the 4h30 continuous-driving guideline of Regulation (EC) 561/2006.
 *
 * This is NOT a tachograph and has no legal value. The counter lives in memory
 * and resets when the app is closed.
 */
'use strict';

class CtDrivingTimer {
  constructor() {
    this.maxContinuous = 4.5 * 3600;   // 4h30
    this.requiredBreak = 45 * 60;      // 45 min
    this.drivingSeconds = 0;
    this.restSeconds = 0;
    this.state = 'REST';               // starts stopped until real movement is detected
    this.warned15 = false;
    this.warnedOver = false;
    this.last = Date.now();
    setInterval(() => this.tick(), 1000);
  }

  tick() {
    const now = Date.now();
    const dt = Math.min(5, (now - this.last) / 1000);
    this.last = now;
    if (this.state === 'DRIVING') {
      this.drivingSeconds += dt;
      this.checkLimits();
    } else {
      this.restSeconds += dt;
      if (this.restSeconds >= this.requiredBreak && this.drivingSeconds > 0) {
        this.drivingSeconds = 0;
        this.warned15 = false;
        this.warnedOver = false;
      }
    }
  }

  /** speedKmh may be null when the fix has no speed. */
  update(speedKmh) {
    if (speedKmh == null) return;
    if (speedKmh > 5 && this.state !== 'DRIVING') {
      this.state = 'DRIVING';
      this.restSeconds = 0;
    } else if (speedKmh <= 3 && this.state === 'DRIVING') {
      this.state = 'REST';
      this.restSeconds = 0;
    }
  }

  checkLimits() {
    const remaining = this.maxContinuous - this.drivingSeconds;
    if (remaining <= 1800 && remaining > 0 && !this.warned15) {
      this.warned15 = true;
      window.ctAudio && window.ctAudio.say(['rest4'], 'Llevas cuatro horas conduciendo. Planifica una pausa.', { priority: 1 });
    }
    if (remaining <= 0 && !this.warnedOver) {
      this.warnedOver = true;
      if (window.ctAudio) {
        window.ctAudio.alarm();
        window.ctAudio.say(['rest45'], 'Cuatro horas y media de conducción. Haz una pausa.', { priority: 2 });
      }
    }
  }

  reset() {
    this.drivingSeconds = 0;
    this.restSeconds = 0;
    this.warned15 = false;
    this.warnedOver = false;
  }

  static format(sec) {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    return `${h}h ${String(m).padStart(2, '0')}m`;
  }

  status() {
    const remaining = Math.max(0, this.maxContinuous - this.drivingSeconds);
    return {
      state: this.state,
      driving: CtDrivingTimer.format(this.drivingSeconds),
      remaining: CtDrivingTimer.format(remaining),
      percent: Math.min(100, this.drivingSeconds / this.maxContinuous * 100),
      nearLimit: remaining <= 1800,
    };
  }
}

window.ctDrivingTimer = new CtDrivingTimer();
