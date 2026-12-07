const logger = {
  verbose: false, // enable for debug logs

  init() {
    this.console = document.getElementById('console');
  },
  info(msg) {
    this.log('[+]', `${msg}`);
  },
  error(msg) {
    this.log('[-]', `${msg}`);
  },
  debug(msg) {
    if (this.verbose) this.log('[*]', `${msg}`);
  },
  log(prefix, msg) {
    if (!this.console) return;

    this.console.append(`${prefix} ${String(msg).replace(/\n/g, `\n${prefix} `)}\n`);
    this.console.scrollTop = this.console.scrollHeight;
  },
};

function update_badges(statusText, statusVariant = '') {
  const statusBadge = document.getElementById('status-badge');
  if (statusBadge) {
    statusBadge.textContent = statusText;
    statusBadge.className = statusVariant ? `badge ${statusVariant}` : 'badge';
  }

  if (typeof version === 'undefined' || version.console === undefined) return;

  const platformBadge = document.getElementById('platform-badge');
  const fwBadge = document.getElementById('fw-badge');
  const moduleBadge = document.getElementById('module-badge');

  if (platformBadge) {
    platformBadge.textContent = version.console === 4 ? 'PS4' : version.console === 5 ? 'PS5' : `Console ${version.console}`;
  }

  if (fwBadge && version.major !== undefined && version.minor !== undefined) {
    fwBadge.textContent = version.toString();
  }

  if (moduleBadge) {
    if (version.console === 4) {
      moduleBadge.textContent = 'Afterglow';
    } else if (version.console === 5) {
      moduleBadge.textContent = version.major < 3 ? 'Lapse' : 'Relapse';
    }
  }
}

window.onerror = function (message, source, line, column, error) {
  let msg = message;

  if (error && error.stack) {
    msg += `\n${error.stack}`;
  } else {
    msg += `\n@${source}:${line}:${column}`;
  }

  update_badges('Error', 'danger');
  logger.error(msg);
  return true;
};

window.onunhandledrejection = function (event) {
  const err = event.reason;

  let msg = err && err.message ? err.message : String(err);

  if (err && err.stack) {
    msg += `\n${err.stack}`;
  }

  update_badges('Error', 'danger');
  logger.error(msg);
};

function load_script(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = resolve;
    script.onerror = () => {
      reject(new Error(`Failed to load script: ${src}`));
    };
    document.head.appendChild(script);
  });
}

async function load_file(src) {
  const res = await fetch(src);

  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${src}`);
  }

  const buf = await res.arrayBuffer();
  return new Uint8Array(buf);
}

async function main() {
  await load_script('src/misc.js');

  version.init();

  switch (version.console) {
    case 4:
      await load_script('src/ps4/impl.js');
      break;
    case 5:
      await load_script('src/ps5/impl.js');
      break;
    default:
      throw new Error(`Unsupported console ${version.console}`);
  }

  await load_script('src/userland.js');
  await userland_main();

  update_badges('Running', 'warning');

  await load_script('src/kernel.js');
  await kernel_main();

  update_badges('Ready', '');
}

logger.init();
main();
