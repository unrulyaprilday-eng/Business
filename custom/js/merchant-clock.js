(function () {
  'use strict';

  // The shared merchant example. Supply MerchantOperationConfig before this script
  // to use an existing merchant's operating region instead.
  const defaults = { country: 'US', currency: 'USD', timeZone: 'America/New_York' };
  const supplied = window.MerchantOperationConfig || {};
  let timeZone = supplied.timeZone || defaults.timeZone;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone }).format(0);
  } catch (error) {
    timeZone = defaults.timeZone;
  }
  const config = Object.freeze({
    country: supplied.country || defaults.country,
    currency: supplied.currency || defaults.currency,
    timeZone
  });
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: config.timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
  });
  const pad = value => String(value).padStart(2, '0');

  function now(timestamp = Date.now()) {
    const instant = new Date(timestamp);
    const parts = {};
    formatter.formatToParts(instant).forEach(part => { parts[part.type] = part.value; });
    const localAsUtc = Date.UTC(Number(parts.year), Number(parts.month) - 1,
      Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second));
    const offsetMinutes = Math.round((localAsUtc - Math.floor(instant.getTime() / 1000) * 1000) / 60000);
    const absolute = Math.abs(offsetMinutes);
    return {
      date: parts.year + '-' + parts.month + '-' + parts.day,
      time: parts.hour + ':' + parts.minute + ':' + parts.second,
      hour: Number(parts.hour),
      minute: Number(parts.minute),
      offset: 'UTC' + (offsetMinutes < 0 ? '\u2212' : '+') + pad(Math.floor(absolute / 60)) + ':' + pad(absolute % 60)
    };
  }

  window.MerchantOperationConfig = config;
  window.MerchantClock = Object.freeze({
    timeZone: config.timeZone, currency: config.currency, country: config.country, now
  });
}());
