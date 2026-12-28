var hosts = {};
var activePolls = {};
var pairingCert = null;
var myUniqueid = '0123456789ABCDEF';
var api = null;
var isInGame = false;
var isDialogOpen = false;
var defaultHostUid = null;
var currentToastTimer = null;
var lastPageBeforeSettings = 'apps';

var RESOLUTION_OPTIONS = [
  { value: '858:480', label: '480p' },
  { value: '1280:720', label: '720p' },
  { value: '1920:1080', label: '1080p' },
  { value: '2560:1440', label: '1440p (PC)' },
  { value: '3840:2160', label: '4K (2160p)' }
];

var FRAMERATE_OPTIONS = [
  { value: 30, label: '30 FPS' },
  { value: 60, label: '60 FPS' }
];

// MUST remain hex strings because wasm/main.cpp uses stoi(codecVideo, 0, 16)
var CODEC_OPTIONS = [
  { value: '0x0001', shortLabel: 'H.264', label: 'H.264' },
  { value: '0x0101', shortLabel: 'HEVC', label: 'HEVC (zalecany 4K)' },
  { value: '0x0201', shortLabel: 'HEVC 10b', label: 'HEVC Main10' },
  { value: '0x1201', shortLabel: 'AV1', label: 'AV1' },
  { value: '0x2201', shortLabel: 'AV1 10b', label: 'AV1 Main10' }
];

var appSettings = {
  resolution: '1920:1080',
  frameRate: 60,
  codecVideo: '0x0101',
  bitrate: 25,
  framePacing: true,
  audioSync: true,
  HDR: false,
  remoteAudio: false,
  optimize: true
};

function findOption(list, value) {
  for (var i = 0; i < list.length; i++) {
    if (String(list[i].value) === String(value)) {
      return list[i];
    }
  }
  return list[0];
}

function getRecommendedBitrate(res, fps) {
  var is30 = String(fps) === '30';
  if (res === '858:480') return is30 ? 4 : 6;
  if (res === '1280:720') return is30 ? 8 : 12;
  if (res === '1920:1080') return is30 ? 15 : 25;
  if (res === '2560:1440') return is30 ? 25 : 40;
  if (res === '3840:2160') return is30 ? 35 : 45;
  return 20;
}

function normalizeCodecValue(val) {
  if (val === null || typeof val === 'undefined') {
    return '0x0101';
  }
  if (typeof val === 'number') {
    var hex = val.toString(16);
    while (hex.length < 4) {
      hex = '0' + hex;
    }
    return '0x' + hex;
  }
  var s = String(val).trim();
  if (s.indexOf('0x') === 0 || s.indexOf('0X') === 0) {
    return '0x' + s.slice(2).toLowerCase();
  }
  var parsed = parseInt(s, 10);
  if (!isNaN(parsed)) {
    var h = parsed.toString(16);
    while (h.length < 4) {
      h = '0' + h;
    }
    return '0x' + h;
  }
  return '0x0101';
}

function loadProductInfos() {
  var modelCodePlaceholder = document.getElementById('modelCodePlaceholder');
  if (!modelCodePlaceholder) {
    return;
  }
  try {
    if (window.tizen && window.tizen.systeminfo) {
      var model = window.tizen.systeminfo.getCapability('http://tizen.org/system/model_name') || 'Nieznany';
      var moonlightVersion = window.tizen.application.getAppInfo().version || '1.0';
      var tizenVersion = window.tizen.systeminfo.getCapability('http://tizen.org/feature/platform.version') || '?';
      modelCodePlaceholder.innerText = 'TV: ' + model + '  •  Tizen ' + tizenVersion + '  •  Moonlight Custom v' + moonlightVersion;
    } else {
      modelCodePlaceholder.innerText = 'Moonlight Custom UI';
    }
  } catch (e) {
    modelCodePlaceholder.innerText = 'Moonlight Custom UI';
  }
}

var repeatAction = null;
var lastInvokeTime = 0;
var repeatStartTimeout = null;
var REPEAT_START_DELAY = 350;
var REPEAT_INTERVAL = 100;

function attachListeners() {
  changeUiModeForNaClLoad();

  $('#addHostCell').on('click', addHost);
  $('#backIcon').on('click', function() {
    Navigation.back();
  });
  $('#quitCurrentApp').on('click', function() {
    stopGameWithConfirmation(false);
  });
  $('#refreshAppsBtn').on('click', function() {
    if (api && api.paired) {
      snackbarLog('Odświeżanie listy gier...');
      api.refreshServerInfo().then(function() {
        api.getAppListWithCacheFlush().then(function() {
          showApps(api);
        }, function() {
          showApps(api);
        });
      }, function() {
        snackbarLog('Nie udało się odświeżyć danych z serwera');
      });
    }
  });
  $('#openSettingsBtn').on('click', openSettingsPage);

  // Settings rows click (mouse/remote OK)
  $('.setting-row').on('click', function() {
    var key = $(this).data('setting');
    if (key) {
      adjustSetting(key, 1);
    }
  });

  // Settings action buttons
  $('#settingManageHosts').on('click', function() {
    showHostsMode();
    Navigation.resetTo(Views.Hosts);
  });
  $('#settingAddHost').on('click', addHost);
  $('#settingRefreshBoxArt').on('click', function() {
    var target = api || getDefaultHost();
    if (!target) {
      snackbarLog('Brak skonfigurowanego serwera');
      return;
    }
    target.purgeBoxArt().then(function() {
      snackbarLog('Cache okładek wyczyszczony — pobieram ponownie');
      if (api && api.paired) {
        target.getAppListWithCacheFlush().then(function() {
          showApps(target);
          Navigation.resetTo(Views.Apps);
        }, function() {
          showApps(target);
          Navigation.resetTo(Views.Apps);
        });
      }
    });
  });
  $('#settingWakeHost').on('click', function() {
    var target = api || getDefaultHost();
    if (!target) {
      snackbarLog('Brak skonfigurowanego serwera');
      return;
    }
    target.sendWOL();
  });
  $('#settingRemoveHost').on('click', function() {
    var target = api || getDefaultHost();
    if (!target) {
      snackbarLog('Brak skonfigurowanego serwera');
      return;
    }
    removeClicked(target);
  });
  $('#settingBackToApps').on('click', closeSettingsPage);

  renderSettingsUI();

  if (typeof Controller !== 'undefined' && Controller.startWatching) {
    Controller.startWatching();
  }
  window.addEventListener('gamepadbuttonpressed', function(e) {
    var pressed = e.detail.pressed;
    var key = e.detail.key;
    var gamepadMapping = {
      0: function() { Navigation.accept(); },
      1: function() { Navigation.back(); },
      8: function() { Navigation.selectBtn(); },
      9: function() { Navigation.startBtn(); },
      12: function() { Navigation.up(); },
      13: function() { Navigation.down(); },
      14: function() { Navigation.left(); },
      15: function() { Navigation.right(); }
    };

    if (pressed) {
      if (gamepadMapping[key]) {
        gamepadMapping[key]();
        repeatAction = gamepadMapping[key];
        lastInvokeTime = Date.now();
        repeatStartTimeout = setTimeout(function() {
          requestAnimationFrame(repeatActionHandler);
        }, REPEAT_START_DELAY);
      }
    } else {
      repeatAction = null;
      clearTimeout(repeatStartTimeout);
    }
  });
}

function sendEscapeToHost() {
  Module.sendLiSendKeyboardEvent((0x80 << 8) | 0x1B, 0x03, 0);
  Module.sendLiSendKeyboardEvent((0x80 << 8) | 0x1B, 0x04, 0);
}

function repeatActionHandler() {
  if (repeatAction && Date.now() - lastInvokeTime > REPEAT_INTERVAL) {
    repeatAction();
    lastInvokeTime = Date.now();
  }
  if (repeatAction) {
    requestAnimationFrame(repeatActionHandler);
  }
}

function changeUiModeForNaClLoad() {
  $('#apps-page').hide();
  $('#hosts-page').hide();
  $('#settings-page').hide();
  $('#naclSpinnerMessage').text('Uruchamianie Moonlight...');
  $('#naclSpinner').css('display', 'block');
}

function renderSettingsUI() {
  var resOpt = findOption(RESOLUTION_OPTIONS, appSettings.resolution);
  var fpsOpt = findOption(FRAMERATE_OPTIONS, appSettings.frameRate);
  var codecOpt = findOption(CODEC_OPTIONS, appSettings.codecVideo);

  $('#valResolution').text(resOpt.label);
  $('#valFramerate').text(fpsOpt.label);
  $('#valCodec').text(codecOpt.label);
  $('#valBitrate').text(appSettings.bitrate + ' Mbps');
  $('#bitrateBarFill').css('width', Math.max(5, Math.min(100, appSettings.bitrate)) + '%');

  setToggleUI('#valFramePacing', appSettings.framePacing);
  setToggleUI('#valAudioSync', appSettings.audioSync);
  setToggleUI('#valHdr', appSettings.HDR);
  setToggleUI('#valRemoteAudio', appSettings.remoteAudio);
  setToggleUI('#valOptimize', appSettings.optimize);

  $('#headerStreamSummary').text(resOpt.label.replace(' (2160p)', '') + ' · ' + fpsOpt.label + ' · ' + codecOpt.shortLabel + ' · ' + appSettings.bitrate + ' Mbps');
  updateSettingsHostSummary();
}

function setToggleUI(selector, isOn) {
  var $el = $(selector);
  if (isOn) {
    $el.addClass('is-on');
  } else {
    $el.removeClass('is-on');
  }
}

function updateSettingsHostSummary() {
  var $box = $('#settingsHostInfo');
  if (!$box.length) {
    return;
  }
  var target = api || getDefaultHost();
  if (!target) {
    $box.html('<div class="host-summary-title">Brak wybranego serwera</div><div class="host-summary-sub">Dodaj serwer, aby rozpocząć streaming</div>');
    return;
  }
  var statusText = target.online ? 'Online' : 'Offline';
  var gameText = target.currentGame !== 0 ? ' · gra uruchomiona' : '';
  $box.html(
    '<div class="host-summary-title">' + escapeHtml(target.hostname || target.address) + '</div>' +
    '<div class="host-summary-sub">' + escapeHtml(target.address || '') + ' · ' + statusText + gameText + '</div>'
  );
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function cycleOption(options, currentVal, delta) {
  var idx = 0;
  for (var i = 0; i < options.length; i++) {
    if (String(options[i].value) === String(currentVal)) {
      idx = i;
      break;
    }
  }
  var nextIdx = (idx + delta + options.length) % options.length;
  return options[nextIdx].value;
}

function adjustSetting(key, delta) {
  if (key === 'resolution') {
    appSettings.resolution = cycleOption(RESOLUTION_OPTIONS, appSettings.resolution, delta);
    storeData('resolution', appSettings.resolution, null);
    appSettings.bitrate = getRecommendedBitrate(appSettings.resolution, appSettings.frameRate);
    storeData('bitrate', String(appSettings.bitrate), null);
    if (appSettings.resolution === '2560:1440') {
      snackbarLogLong('Uwaga: dekoder Tizen 5.5 może zawieszać się na 1440p — zalecane 1080p lub 4K HEVC');
    }
  } else if (key === 'frameRate') {
    appSettings.frameRate = cycleOption(FRAMERATE_OPTIONS, appSettings.frameRate, delta);
    storeData('frameRate', appSettings.frameRate, null);
    appSettings.bitrate = getRecommendedBitrate(appSettings.resolution, appSettings.frameRate);
    storeData('bitrate', String(appSettings.bitrate), null);
  } else if (key === 'codecVideo') {
    appSettings.codecVideo = cycleOption(CODEC_OPTIONS, appSettings.codecVideo, delta);
    storeData('codecVideo', appSettings.codecVideo, null);
    renderSettingsUI();
    showRestartMoonlightDialog();
    return;
  } else if (key === 'bitrate') {
    var nextBitrate = appSettings.bitrate + (delta * 5);
    if (nextBitrate < 5) nextBitrate = 5;
    if (nextBitrate > 100) nextBitrate = 100;
    appSettings.bitrate = nextBitrate;
    storeData('bitrate', String(appSettings.bitrate), null);
  } else if (key === 'framePacing' || key === 'audioSync' || key === 'HDR' || key === 'remoteAudio' || key === 'optimize') {
    appSettings[key] = !appSettings[key];
    storeData(key, appSettings[key], null);
  }
  renderSettingsUI();
}

function getDefaultHost() {
  if (defaultHostUid && hosts[defaultHostUid]) {
    return hosts[defaultHostUid];
  }
  var keys = Object.keys(hosts);
  if (keys.length > 0) {
    return hosts[keys[0]];
  }
  return null;
}

function updateAddHostVisibility() {
  var count = Object.keys(hosts).length;
  var addCell = document.getElementById('addHostCell');
  if (addCell) {
    addCell.style.display = count > 0 ? 'none' : 'flex';
  }
  var badge = document.getElementById('hostsCountBadge');
  if (badge) {
    badge.textContent = count > 0
      ? 'Wybierz serwer (' + count + ') — dodawanie kolejnego w Ustawieniach'
      : 'Dodaj pierwszy serwer, aby rozpocząć grę';
  }
}

function startPollingHosts() {
  for (var hostUID in hosts) {
    if (hosts.hasOwnProperty(hostUID)) {
      beginBackgroundPollingOfHost(hosts[hostUID]);
    }
  }
}

function stopPollingHosts() {
  for (var hostUID in hosts) {
    if (hosts.hasOwnProperty(hostUID)) {
      stopBackgroundPollingOfHost(hosts[hostUID]);
    }
  }
}

function beginBackgroundPollingOfHost(host) {
  if (activePolls[host.serverUid]) {
    return;
  }
  var updateCardState = function() {
    var el = document.getElementById('host-container-' + host.serverUid);
    if (!el) {
      return;
    }
    var pill = el.querySelector('.host-status-pill');
    if (host.online) {
      el.classList.remove('host-cell-inactive');
      if (pill) pill.textContent = 'Online';
    } else {
      el.classList.add('host-cell-inactive');
      if (pill) pill.textContent = 'Offline';
    }
  };

  updateCardState();
  host.pollServer(function() {
    updateCardState();
    activePolls[host.serverUid] = window.setInterval(function() {
      host.pollServer(function() {
        updateCardState();
      });
    }, 5000);
  });
}

function stopBackgroundPollingOfHost(host) {
  if (activePolls[host.serverUid]) {
    window.clearInterval(activePolls[host.serverUid]);
    delete activePolls[host.serverUid];
  }
}

function discoverHostsViaMdns() {
  if (typeof findNvService !== 'function') {
    return;
  }
  findNvService(function(finder) {
    if (finder && finder.byService_ && finder.byService_['_nvstream._tcp']) {
      var ips = Object.keys(finder.byService_['_nvstream._tcp']);
      ips.forEach(function(ip) {
        if (finder.byService_['_nvstream._tcp'][ip]) {
          var discovered = new NvHTTP(ip, myUniqueid);
          discovered.pollServer(function(h) {
            if (!h.online) {
              return;
            }
            if (hosts[h.serverUid] != null) {
              hosts[h.serverUid].address = h.address;
              hosts[h.serverUid].updateExternalAddressIP4();
            } else {
              addHostToGrid(h, true);
              beginBackgroundPollingOfHost(h);
            }
            saveHosts();
          });
        }
      });
    }
  });
}

function updateMacAddress(host) {
  if (host.macAddress && host.macAddress !== '00:00:00:00:00:00') {
    if (hosts[host.serverUid] && hosts[host.serverUid].macAddress !== host.macAddress) {
      hosts[host.serverUid].macAddress = host.macAddress;
      saveHosts();
    }
  }
}

function snackbarLog(givenMessage) {
  showToast(givenMessage, 2400);
}

function snackbarLogLong(givenMessage) {
  showToast(givenMessage, 4800);
}

function showToast(message, duration) {
  console.log('%c[index.js, toast]', 'color: #38bdf8;', message);
  var $toast = $('#snackbar');
  $toast.find('.tv-toast-text').text(message);
  $toast.addClass('is-visible');
  if (currentToastTimer) {
    clearTimeout(currentToastTimer);
  }
  currentToastTimer = setTimeout(function() {
    $toast.removeClass('is-visible');
  }, duration || 2500);
}

function moduleDidLoad() {
  loadHTTPCerts();
}

function pairTo(nvhttpHost, onSuccess, onFailure) {
  if (!onFailure) {
    onFailure = function() {};
  }

  if (!pairingCert) {
    snackbarLog('Błąd: certyfikat parowania nie został jeszcze utworzony.');
    onFailure();
    return;
  }

  nvhttpHost.pollServer(function() {
    if (!nvhttpHost.online) {
      snackbarLogLong('Nie udało się połączyć z ' + nvhttpHost.hostname + '. Sprawdź czy serwer działa.');
      onFailure();
      return;
    }

    if (nvhttpHost.paired) {
      onSuccess();
      return;
    }

    var randomNumber = String('0000' + (Math.random() * 10000 | 0)).slice(-4);
    var pairingDialog = document.querySelector('#pairingDialog');
    $('#pairingDialogText').html(
      'Wpisz poniższy kod PIN na serwerze Moonshine / Sunshine:<br><br>' +
      '<strong style="font-size:34px;color:#38bdf8;letter-spacing:6px;">' + randomNumber + '</strong><br><br>' +
      'To okno zamknie się automatycznie po zakończeniu parowania.'
    );
    try { pairingDialog.close(); } catch (e) {}
    pairingDialog.showModal();
    Navigation.push(Views.PairingDialog);

    $('#cancelPairingDialog').off('click');
    $('#cancelPairingDialog').on('click', function() {
      pairingDialog.close();
      Navigation.pop();
    });

    nvhttpHost.pair(randomNumber).then(function() {
      snackbarLog('Parowanie zakończone sukcesem');
      try { pairingDialog.close(); } catch (e) {}
      Navigation.pop();
      onSuccess();
    }, function() {
      snackbarLogLong('Nie udało się sparować z ' + nvhttpHost.hostname);
      if (nvhttpHost.currentGame !== 0) {
        $('#pairingDialogText').html('Błąd: serwer ' + escapeHtml(nvhttpHost.hostname) + ' jest zajęty. Zatrzymaj strumień przed parowaniem.');
      } else {
        $('#pairingDialogText').html('Błąd parowania z serwerem ' + escapeHtml(nvhttpHost.hostname) + '.');
      }
      onFailure();
    });
  });
}

function setDefaultHost(host) {
  if (host && host.serverUid) {
    defaultHostUid = host.serverUid;
    storeData('defaultHostUid', defaultHostUid, null);
  }
}

function hostChosen(host) {
  if (!host.online) {
    snackbarLog('Serwer ' + host.hostname + ' jest offline — sprawdź połączenie lub użyj Wake-on-LAN w Ustawieniach');
    return;
  }

  stopPollingHosts();
  api = host;
  setDefaultHost(host);

  if (!host.paired) {
    pairTo(host, function() {
      saveHosts();
      showApps(host);
      Navigation.resetTo(Views.Apps);
    }, function() {
      startPollingHosts();
    });
  } else {
    showApps(host);
    Navigation.resetTo(Views.Apps);
  }
}

function addHost() {
  var modal = document.querySelector('#addHostDialog');
  modal.showModal();
  Navigation.push(Views.AddHostDialog);

  $('#cancelAddHost').off('click');
  $('#cancelAddHost').on('click', function() {
    modal.close();
    Navigation.pop();
  });

  $('#continueAddHost').off('click');
  $('#continueAddHost').on('click', function() {
    var $btn = $(this);
    $btn.prop('disabled', true);
    var inputHost;
    if ($('#manualInputToggle').prop('checked')) {
      inputHost = $('#manualIPAddress').val().trim();
    } else {
      inputHost = $('#ipPart1').val() + '.' + $('#ipPart2').val() + '.' + $('#ipPart3').val() + '.' + $('#ipPart4').val();
    }
    var newHost = new NvHTTP(inputHost, myUniqueid, inputHost);

    newHost.refreshServerInfoAtAddress(inputHost).then(function() {
      modal.close();
      Navigation.pop();

      if (hosts[newHost.serverUid] != null) {
        hosts[newHost.serverUid].address = newHost.address;
        hosts[newHost.serverUid].userEnteredAddress = newHost.userEnteredAddress;
        pairTo(hosts[newHost.serverUid], function() {
          saveHosts();
          hostChosen(hosts[newHost.serverUid]);
        });
      } else {
        pairTo(newHost, function() {
          addHostToGrid(newHost);
          setDefaultHost(newHost);
          saveHosts();
          api = newHost;
          showApps(newHost);
          Navigation.resetTo(Views.Apps);
        });
      }
      $btn.prop('disabled', false);
    }, function() {
      snackbarLogLong('Nie udało się połączyć z ' + inputHost + '. Sprawdź adres IP i czy Moonshine działa.');
      $btn.prop('disabled', false);
    });
  });
}

function addHostToGrid(host, ismDNSDiscovered) {
  var existing = document.getElementById('host-container-' + host.serverUid);
  if (existing) {
    hosts[host.serverUid] = host;
    updateAddHostVisibility();
    return;
  }

  var card = document.createElement('div');
  card.className = 'host-card' + (host.serverUid === defaultHostUid ? ' host-default' : '');
  card.id = 'host-container-' + host.serverUid;
  card.setAttribute('role', 'button');
  card.tabIndex = 0;

  card.innerHTML =
    '<div class="host-status-pill">' + (host.online ? 'Online' : 'Sprawdzam...') + '</div>' +
    '<div class="host-card-icon"><i class="material-icons">tv</i></div>' +
    '<div class="host-card-name">' + escapeHtml(host.hostname || host.address) + '</div>' +
    '<div class="host-card-sub">' + escapeHtml(host.address || '') + '</div>';

  card.addEventListener('click', function() {
    hostChosen(host);
  });

  var grid = document.getElementById('host-grid');
  grid.appendChild(card);
  hosts[host.serverUid] = host;
  if (ismDNSDiscovered) {
    hosts[host.serverUid].updateExternalAddressIP4();
  }
  updateAddHostVisibility();
}

function removeClicked(host) {
  var deleteHostDialog = document.querySelector('#deleteHostDialog');
  document.getElementById('deleteHostDialogText').innerHTML =
    'Czy na pewno chcesz usunąć serwer <strong>' + escapeHtml(host.hostname || host.address) + '</strong> z listy?';
  deleteHostDialog.showModal();
  Navigation.push(Views.DeleteHostDialog);

  $('#cancelDeleteHost').off('click');
  $('#cancelDeleteHost').on('click', function() {
    deleteHostDialog.close();
    Navigation.pop();
  });

  $('#continueDeleteHost').off('click');
  $('#continueDeleteHost').on('click', function() {
    stopBackgroundPollingOfHost(host);
    $('#host-container-' + host.serverUid).remove();
    delete hosts[host.serverUid];
    if (defaultHostUid === host.serverUid) {
      defaultHostUid = null;
      storeData('defaultHostUid', null, null);
    }
    if (api && api.serverUid === host.serverUid) {
      api = null;
    }
    saveHosts();
    deleteHostDialog.close();
    Navigation.pop();
    snackbarLog('Usunięto serwer');
    if (Object.keys(hosts).length === 0) {
      showHostsMode();
      Navigation.resetTo(Views.Hosts);
    } else {
      updateSettingsHostSummary();
    }
  });
}

window.removeClicked = removeClicked;

function showRestartMoonlightDialog() {
  var restartMoonlightDialog = document.querySelector('#restartMoonlightDialog');
  restartMoonlightDialog.showModal();
  Navigation.push(Views.RestartMoonlightDialog);
  isDialogOpen = true;

  $('#pressOK').off('click');
  $('#pressOK').on('click', function() {
    restartMoonlightDialog.close();
    isDialogOpen = false;
    Navigation.pop();
  });
}

function showTerminateMoonlightDialog() {
  var terminateMoonlightDialog = document.querySelector('#terminateMoonlightDialog');
  terminateMoonlightDialog.showModal();
  Navigation.push(Views.TerminateMoonlightDialog);
  isDialogOpen = true;

  $('#cancelTerminateMoonlight').off('click');
  $('#cancelTerminateMoonlight').on('click', function() {
    terminateMoonlightDialog.close();
    isDialogOpen = false;
    Navigation.pop();
  });

  $('#exitTerminateMoonlight').off('click');
  $('#exitTerminateMoonlight').on('click', function() {
    terminateMoonlightDialog.close();
    isDialogOpen = false;
    Navigation.pop();
    if (window.tizen && window.tizen.application) {
      window.tizen.application.getCurrentApplication().exit();
    }
  });
}

function sortTitles(list, sortOrder) {
  return list.slice().sort(function(a, b) {
    var titleA = a.title.toLowerCase();
    var titleB = b.title.toLowerCase();
    if (sortOrder === 'DESC') {
      return titleA < titleB ? 1 : (titleA > titleB ? -1 : 0);
    }
    return titleA < titleB ? -1 : (titleA > titleB ? 1 : 0);
  });
}

function updateHeaderHostBadge(host) {
  if (!host) {
    $('#headerHostBadge').hide();
    return;
  }
  $('#headerHostName').text(host.hostname || host.address);
  if (host.online) {
    $('#headerHostDot').removeClass('offline');
  } else {
    $('#headerHostDot').addClass('offline');
  }
  $('#headerHostBadge').css('display', 'flex');
  renderSettingsUI();
}

function updateRunningGameUI(host, appList) {
  if (!host || !host.currentGame || host.currentGame === 0) {
    $('#quitCurrentApp').hide();
    $('#runningBanner').hide();
    $('.game-container').removeClass('current-game');
    $('.game-running-badge').remove();
    updateSettingsHostSummary();
    return;
  }

  var runningTitle = 'Aktywna gra';
  if (appList && appList.length) {
    for (var i = 0; i < appList.length; i++) {
      if (appList[i].id === host.currentGame) {
        runningTitle = appList[i].title;
        break;
      }
    }
  } else if (host._memCachedApplist) {
    for (var j = 0; j < host._memCachedApplist.length; j++) {
      if (host._memCachedApplist[j].id === host.currentGame) {
        runningTitle = host._memCachedApplist[j].title;
        break;
      }
    }
  }

  $('#quitCurrentAppLabel').text('Zamknij: ' + runningTitle);
  $('#quitCurrentApp').css('display', 'flex');
  $('#runningBannerTitle').text('W tle działa: ' + runningTitle);
  if (isElementVisible(document.getElementById('apps-page'))) {
    $('#runningBanner').css('display', 'flex');
  }

  $('.game-container').removeClass('current-game');
  $('.game-running-badge').remove();
  var runningCard = document.getElementById('game-' + host.currentGame);
  if (runningCard) {
    runningCard.classList.add('current-game');
    var badge = document.createElement('div');
    badge.className = 'game-running-badge';
    badge.textContent = 'URUCHOMIONA';
    runningCard.appendChild(badge);
  }
  updateSettingsHostSummary();
}

function showApps(host) {
  if (!host || !host.paired) {
    return;
  }

  showAppsMode();
  updateHeaderHostBadge(host);
  $('#appsPageTitle').text('Biblioteka gier');
  $('#naclSpinnerMessage').text('Ładowanie gier...');
  $('#naclSpinner').css('display', 'block');

  host.getAppList().then(function(appList) {
    $('#naclSpinner').hide();
    var grid = document.getElementById('game-grid');
    grid.innerHTML = '';

    $('#appsCountBadge').text(appList.length + (appList.length === 1 ? ' gra' : ' gier'));

    if (appList.length === 0) {
      grid.innerHTML = '<div class="empty-state"><img src="static/res/applist_empty.svg" alt=""><br>Lista gier jest pusta</div>';
      updateRunningGameUI(host, []);
      return;
    }

    var sortedAppList = sortTitles(appList, 'ASC');
    sortedAppList.forEach(function(app) {
      var card = document.createElement('div');
      card.id = 'game-' + app.id;
      card.className = 'game-container';
      card.setAttribute('role', 'link');
      card.tabIndex = 0;
      card.title = app.title;

      var titleDiv = document.createElement('div');
      titleDiv.className = 'game-title';
      titleDiv.textContent = app.title;
      card.appendChild(titleDiv);

      card.addEventListener('click', function() {
        startGame(host, app.id);
      });
      card.addEventListener('mouseover', function() {
        focusGameCard(card);
      });

      grid.appendChild(card);

      var img = new Image();
      img.onload = function() {
        img.classList.add('fade-in');
      };
      host.getBoxArt(app.id).then(function(dataUrl) {
        img.src = dataUrl;
      }, function() {
        img.src = 'static/res/placeholder_error.svg';
      });
      card.appendChild(img);
    });

    updateRunningGameUI(host, sortedAppList);
    var cards = getVisibleGameCards();
    if (cards.length > 0 && !isInGame) {
      focusGameCard(cards[0]);
    }
  }, function() {
    $('#naclSpinner').hide();
    var grid = document.getElementById('game-grid');
    grid.innerHTML = '<div class="empty-state"><img src="static/res/applist_error.svg" alt=""><br>Nie udało się pobrać listy gier</div>';
    snackbarLog('Nie udało się pobrać listy gier z serwera');
  });
}

function showAppsMode() {
  document.body.classList.remove('streaming');
  $('#main-navigation').show();
  $('#apps-page').show();
  $('#hosts-page').hide();
  $('#settings-page').hide();
  $('#backIcon').hide();
  $('#refreshAppsBtn').css('display', 'flex');
  $('#openSettingsBtn').css('display', 'flex');
  $('#loadingSpinner').hide();
  $('#nacl_module').css('display', 'none');
  $('#main-content').removeClass('fullscreen');
  $('#listener').removeClass('fullscreen');
  isInGame = false;
  lastPageBeforeSettings = 'apps';
  stopPollingHosts();
  Navigation.start();
}

function showHostsMode() {
  document.body.classList.remove('streaming');
  $('#main-navigation').show();
  $('#apps-page').hide();
  $('#hosts-page').show();
  $('#settings-page').hide();
  $('#quitCurrentApp').hide();
  $('#refreshAppsBtn').hide();
  $('#runningBanner').hide();
  $('#openSettingsBtn').css('display', 'flex');
  if (api && api.paired && api.online) {
    $('#backIcon').css('display', 'flex');
  } else {
    $('#backIcon').hide();
  }
  $('#loadingSpinner').hide();
  $('#nacl_module').css('display', 'none');
  $('#main-content').removeClass('fullscreen');
  $('#listener').removeClass('fullscreen');
  isInGame = false;
  lastPageBeforeSettings = 'hosts';
  updateAddHostVisibility();
  startPollingHosts();
  Navigation.start();
}

function openSettingsPage() {
  document.body.classList.remove('streaming');
  if (isElementVisible(document.getElementById('apps-page'))) {
    lastPageBeforeSettings = 'apps';
  } else if (isElementVisible(document.getElementById('hosts-page'))) {
    lastPageBeforeSettings = 'hosts';
  }
  $('#main-navigation').show();
  $('#apps-page').hide();
  $('#hosts-page').hide();
  $('#settings-page').show();
  $('#backIcon').css('display', 'flex');
  $('#refreshAppsBtn').hide();
  $('#runningBanner').hide();
  renderSettingsUI();
  Navigation.push(Views.Settings);
}

function closeSettingsPage() {
  if (lastPageBeforeSettings === 'apps' && api && api.paired) {
    showAppsMode();
    updateRunningGameUI(api);
    Navigation.resetTo(Views.Apps);
  } else {
    showHostsMode();
    Navigation.resetTo(Views.Hosts);
  }
}

function startGame(host, appID) {
  if (!host || !host.paired) {
    return;
  }

  host.refreshServerInfo().then(function() {
    host.getAppById(appID).then(function(appToStart) {
      if (!appToStart) {
        snackbarLog('Nie znaleziono wybranej gry');
        return;
      }

      if (host.currentGame !== 0 && host.currentGame !== appID) {
        host.getAppById(host.currentGame).then(function(currentApp) {
          var runningName = currentApp ? currentApp.title : 'aktywną grę';
          openQuitDialog(
            'Inna gra jest uruchomiona',
            'Gra <strong>' + escapeHtml(runningName) + '</strong> jest już uruchomiona. Czy chcesz ją zamknąć i uruchomić <strong>' + escapeHtml(appToStart.title) + '</strong>?',
            'Anuluj',
            'Zamknij i uruchom',
            function() {
              stopGame(host, function() {
                startGame(host, appID);
              });
            }
          );
        });
        return;
      }

      var frameRate = String(appSettings.frameRate);
      var codecVideo = normalizeCodecValue(appSettings.codecVideo);
      var optimize = appSettings.optimize ? 1 : 0;
      var parts = appSettings.resolution.split(':');
      var streamWidth = parts[0];
      var streamHeight = parts[1];
      var bitrate = parseInt(appSettings.bitrate, 10) * 1000;
      var framePacingEnabled = appSettings.framePacing ? 1 : 0;
      var audioSyncEnabled = appSettings.audioSync ? 1 : 0;
      var hdrEnabled = appSettings.HDR ? 1 : 0;

      var rikey = generateRemoteInputKey();
      var rikeyid = generateRemoteInputKeyId();
      var gamepadMask = getConnectedGamepadMask();

      $('#loadingMessage').text('Uruchamianie ' + appToStart.title + '...');
      playGameMode();

      if (host.currentGame === appID) {
        return host.resumeApp(rikey, rikeyid, 0x030002).then(function(launchResult) {
          var $xml = $($.parseXML(launchResult.toString()));
          var $root = $xml.find('root');
          if ($root.attr('status_code') != 200) {
            snackbarLogLong('Błąd ' + $root.attr('status_code') + ': ' + $root.attr('status_message'));
            showApps(host);
            Navigation.resetTo(Views.Apps);
            return;
          }
          sendMessage('startRequest', [
            host.address,
            streamWidth,
            streamHeight,
            frameRate,
            bitrate.toString(),
            rikey,
            rikeyid.toString(),
            host.appVersion,
            '',
            $root.find('sessionUrl0').text().trim(),
            framePacingEnabled,
            audioSyncEnabled,
            hdrEnabled,
            codecVideo,
            host.serverCodecSupportMode
          ]);
        }, function() {
          snackbarLogLong('Nie udało się wznowić sesji gry');
          showApps(host);
          Navigation.resetTo(Views.Apps);
        });
      }

      var remoteAudioEnabled = appSettings.remoteAudio ? 1 : 0;
      host.launchApp(
        appID,
        streamWidth + 'x' + streamHeight + 'x' + frameRate,
        optimize,
        rikey,
        rikeyid,
        remoteAudioEnabled,
        0x030002,
        gamepadMask
      ).then(function(launchResult) {
        var $xml = $($.parseXML(launchResult.toString()));
        var $root = $xml.find('root');
        if ($root.attr('status_code') != 200) {
          snackbarLogLong('Błąd ' + $root.attr('status_code') + ': ' + $root.attr('status_message'));
          showApps(host);
          Navigation.resetTo(Views.Apps);
          return;
        }
        sendMessage('startRequest', [
          host.address,
          streamWidth,
          streamHeight,
          frameRate,
          bitrate.toString(),
          rikey,
          rikeyid.toString(),
          host.appVersion,
          '',
          $root.find('sessionUrl0').text().trim(),
          framePacingEnabled,
          audioSyncEnabled,
          hdrEnabled,
          codecVideo,
          host.serverCodecSupportMode
        ]);
      }, function() {
        snackbarLogLong('Nie udało się uruchomić gry na serwerze');
        showApps(host);
        Navigation.resetTo(Views.Apps);
      });
    });
  }, function() {
    snackbarLogLong('Brak odpowiedzi z serwera');
  });
}

function playGameMode() {
  isInGame = true;
  $('#main-navigation').hide();
  $('#apps-page').hide();
  $('#hosts-page').hide();
  $('#settings-page').hide();
  $('#main-content').addClass('fullscreen');
  $('#listener').addClass('fullscreen');

  fullscreenNaclModule();
  $('#loadingSpinner').css('display', 'block');
  Navigation.stop();
}

function fullscreenNaclModule() {
  var parts = appSettings.resolution.split(':');
  var streamWidth = parseInt(parts[0], 10);
  var streamHeight = parseInt(parts[1], 10);
  var screenWidth = window.innerWidth;
  var screenHeight = window.innerHeight;
  var zoom = Math.min(screenWidth / streamWidth, screenHeight / streamHeight);

  var moduleEl = $('#nacl_module')[0];
  moduleEl.width = zoom * streamWidth;
  moduleEl.height = zoom * streamHeight;
  moduleEl.style.paddingTop = ((screenHeight - moduleEl.height) / 2) + 'px';
  moduleEl.focus();
  moduleEl.dispatchEvent(new Event('mousedown'));
}

function openQuitDialog(title, htmlText, cancelLabel, confirmLabel, onConfirm) {
  var quitAppDialog = document.querySelector('#quitAppDialog');
  $('#quitAppDialogTitle').text(title);
  $('#quitAppDialogText').html(htmlText);
  $('#cancelQuitApp').text(cancelLabel);
  $('#continueQuitApp').text(confirmLabel);
  quitAppDialog.showModal();
  Navigation.push(Views.CloseAppDialog);

  $('#cancelQuitApp').off('click');
  $('#cancelQuitApp').on('click', function() {
    quitAppDialog.close();
    Navigation.pop();
  });

  $('#continueQuitApp').off('click');
  $('#continueQuitApp').on('click', function() {
    quitAppDialog.close();
    Navigation.pop();
    if (typeof onConfirm === 'function') {
      onConfirm();
    }
  });
}

function stopGameWithConfirmation(fromStreamDisconnect) {
  if (!api || !api.paired) {
    snackbarLog('Brak aktywnego serwera');
    return;
  }

  api.refreshServerInfo().then(function() {
    if (api.currentGame === 0) {
      updateRunningGameUI(api);
      if (!fromStreamDisconnect) {
        snackbarLog('Żadna gra nie jest aktualnie uruchomiona');
      }
      return;
    }

    api.getAppById(api.currentGame).then(function(currentGame) {
      var title = currentGame ? currentGame.title : 'aktywną grę';
      if (fromStreamDisconnect) {
        openQuitDialog(
          'Gra nadal działa na serwerze',
          'Przerwano podgląd gry <strong>' + escapeHtml(title) + '</strong>. Czy chcesz ją zamknąć na serwerze, czy zostawić w tle?',
          'Zostaw w tle',
          'Zamknij grę',
          function() { stopGame(api); }
        );
      } else {
        openQuitDialog(
          'Zamknąć grę?',
          'Czy na pewno chcesz zamknąć <strong>' + escapeHtml(title) + '</strong> na serwerze? Niezapisane dane zostaną utracone.',
          'Anuluj',
          'Zamknij grę',
          function() { stopGame(api); }
        );
      }
    }, function() {
      openQuitDialog(
        'Zamknąć grę?',
        'Czy na pewno chcesz zamknąć uruchomioną grę na serwerze?',
        fromStreamDisconnect ? 'Zostaw w tle' : 'Anuluj',
        'Zamknij grę',
        function() { stopGame(api); }
      );
    });
  }, function() {
    snackbarLogLong('Nie udało się sprawdzić stanu serwera');
  });
}

function stopGame(host, callbackFunction) {
  isInGame = false;
  if (!host || !host.paired) {
    return;
  }

  $('#naclSpinnerMessage').text('Zamykanie gry na serwerze...');
  $('#naclSpinner').css('display', 'block');

  host.refreshServerInfo().then(function() {
    if (host.currentGame === 0) {
      $('#naclSpinner').hide();
      updateRunningGameUI(host);
      snackbarLog('Żadna gra nie była uruchomiona');
      if (typeof callbackFunction === 'function') {
        callbackFunction();
      }
      return;
    }

    host.quitApp().then(function() {
      $('#naclSpinner').hide();
      snackbarLog('Sesja gry została zamknięta');
      updateRunningGameUI(host);
      showApps(host);
      Navigation.resetTo(Views.Apps);
      if (typeof callbackFunction === 'function') {
        callbackFunction();
      }
    }, function(err) {
      $('#naclSpinner').hide();
      console.error('%c[index.js, stopGame]', 'color:red;', 'quitApp failed:', err);
      snackbarLogLong('Nie udało się zamknąć gry na serwerze');
    });
  }, function(err) {
    $('#naclSpinner').hide();
    console.error('%c[index.js, stopGame]', 'color:red;', 'refreshServerInfo failed:', err);
    snackbarLogLong('Brak odpowiedzi z serwera podczas zamykania gry');
  });
}

/* IndexedDB (100% compatible with original GameStreamingDB schema) */
var indexedDB = null;
var dbVersion = 1.0;
var db = null;
var dbName = 'GameStreamingDB';
var storeName = 'GameStreamingStore';

function createObjectStore(dataBase) {
  if (!dataBase.objectStoreNames.contains(storeName)) {
    dataBase.createObjectStore(storeName);
  }
}

function openIndexDB(callback) {
  if (db) {
    callback();
    return;
  }
  if (!indexedDB) {
    indexedDB = self.indexedDB;
  }
  var request = indexedDB.open(dbName, dbVersion);
  request.onerror = function(event) {
    console.error('Error creating/accessing IndexedDB database', event);
  };
  request.onsuccess = function() {
    db = request.result;
    callback();
  };
  request.onupgradeneeded = function(event) {
    createObjectStore(event.target.result);
  };
}

function callCb(key, value, callbackFunction) {
  var obj = {};
  obj[key] = value;
  callbackFunction(obj);
}

function getData(key, callbackFunction) {
  var cb = function() {
    try {
      var transaction = db.transaction(storeName, 'readonly');
      var readRequest = transaction.objectStore(storeName).get(key);
      readRequest.onsuccess = function() {
        var value = null;
        if (readRequest.result) {
          value = JSON.parse(readRequest.result);
        }
        callCb(key, value, callbackFunction);
      };
      transaction.onerror = function() {
        callCb(key, null, callbackFunction);
      };
    } catch (e) {
      callCb(key, null, callbackFunction);
    }
  };
  if (db) {
    cb();
  } else {
    openIndexDB(cb);
  }
}

function storeData(key, data, callbackFunction) {
  var cb = function() {
    try {
      var transaction = db.transaction(storeName, 'readwrite');
      transaction.objectStore(storeName).put(JSON.stringify(data), key);
      transaction.oncomplete = function() {
        if (typeof callbackFunction === 'function') {
          callbackFunction();
        }
      };
    } catch (e) {
      console.error('storeData exception:', key, e);
    }
  };
  if (db) {
    cb();
  } else {
    openIndexDB(cb);
  }
}

function saveHosts() {
  storeData('hosts', hosts, null);
  updateAddHostVisibility();
}

function initSamsungKeys() {
  var handler = {
    initRemoteController: true,
    buttonsToRegister: [
      'ColorF0Red',
      'ColorF1Green',
      'ColorF2Yellow',
      'ColorF3Blue',
      'Source',
      'ChannelList',
      'ChannelDown',
      'ChannelUp'
    ],
    onKeydownListener: remoteControllerHandler
  };
  if (typeof platformOnLoad === 'function') {
    platformOnLoad(handler);
  }
}

function loadUserData() {
  openIndexDB(function() {
    getData('codecVideo', function(v) {
      if (v.codecVideo != null) appSettings.codecVideo = normalizeCodecValue(v.codecVideo);
      renderSettingsUI();
    });
    getData('resolution', function(v) {
      if (v.resolution != null) appSettings.resolution = v.resolution;
      renderSettingsUI();
    });
    getData('frameRate', function(v) {
      if (v.frameRate != null) appSettings.frameRate = parseInt(v.frameRate, 10) || 60;
      renderSettingsUI();
    });
    getData('bitrate', function(v) {
      if (v.bitrate != null) appSettings.bitrate = parseInt(v.bitrate, 10) || 20;
      renderSettingsUI();
    });
    getData('remoteAudio', function(v) {
      if (v.remoteAudio != null) appSettings.remoteAudio = Boolean(v.remoteAudio);
      renderSettingsUI();
    });
    getData('optimize', function(v) {
      if (v.optimize != null) appSettings.optimize = Boolean(v.optimize);
      renderSettingsUI();
    });
    getData('framePacing', function(v) {
      if (v.framePacing != null) appSettings.framePacing = Boolean(v.framePacing);
      renderSettingsUI();
    });
    getData('HDR', function(v) {
      if (v.HDR != null) appSettings.HDR = Boolean(v.HDR);
      renderSettingsUI();
    });
    getData('audioSync', function(v) {
      if (v.audioSync != null) appSettings.audioSync = Boolean(v.audioSync);
      renderSettingsUI();
    });
    getData('defaultHostUid', function(v) {
      if (v.defaultHostUid != null) defaultHostUid = v.defaultHostUid;
    });
  });
}

function bootAfterHttpInit() {
  getData('defaultHostUid', function(defObj) {
    if (defObj.defaultHostUid != null) {
      defaultHostUid = defObj.defaultHostUid;
    }

    getData('hosts', function(previousValue) {
      var savedHosts = previousValue.hosts != null ? previousValue.hosts : {};
      hosts = {};
      for (var hostUID in savedHosts) {
        if (savedHosts.hasOwnProperty(hostUID)) {
          var raw = savedHosts[hostUID];
          var revivedHost = new NvHTTP(raw.address, myUniqueid, raw.userEnteredAddress, raw.macAddress);
          revivedHost.serverUid = raw.serverUid;
          revivedHost.externalIP = raw.externalIP;
          revivedHost.hostname = raw.hostname;
          revivedHost.ppkstr = raw.ppkstr;
          addHostToGrid(revivedHost);
        }
      }

      updateAddHostVisibility();
      var defaultHost = getDefaultHost();

      if (defaultHost) {
        $('#naclSpinnerMessage').text('Łączenie z ' + (defaultHost.hostname || defaultHost.address) + '...');
        $('#naclSpinner').css('display', 'block');

        defaultHost.pollServer(function() {
          $('#naclSpinner').hide();
          if (defaultHost.online && defaultHost.paired) {
            api = defaultHost;
            showApps(defaultHost);
            Navigation.resetTo(Views.Apps);
          } else if (defaultHost.online && !defaultHost.paired) {
            api = defaultHost;
            showHostsMode();
            Navigation.resetTo(Views.Hosts);
            pairTo(defaultHost, function() {
              saveHosts();
              showApps(defaultHost);
              Navigation.resetTo(Views.Apps);
            });
          } else {
            showHostsMode();
            Navigation.resetTo(Views.Hosts);
            snackbarLogLong('Serwer ' + (defaultHost.hostname || defaultHost.address) + ' jest niedostępny');
          }
        });
      } else {
        $('#naclSpinner').hide();
        showHostsMode();
        Navigation.resetTo(Views.Hosts);
        discoverHostsViaMdns();
      }
    });
  });
}

function loadHTTPCerts() {
  openIndexDB(loadHTTPCertsCb);
}

function loadHTTPCertsCb() {
  getData('cert', function(savedCert) {
    if (savedCert.cert != null) {
      pairingCert = savedCert.cert;
    }

    if (!pairingCert) {
      sendMessage('makeCert', []).then(function(cert) {
        storeData('cert', cert, null);
        pairingCert = cert;
        return sendMessage('httpInit', [pairingCert.cert, pairingCert.privateKey, myUniqueid]);
      }).then(function() {
        bootAfterHttpInit();
      }, function(err) {
        console.error('Failed cert/httpInit:', err);
        $('#naclSpinner').hide();
        snackbarLogLong('Błąd inicjalizacji certyfikatu Moonlight');
      });
    } else {
      sendMessage('httpInit', [pairingCert.cert, pairingCert.privateKey, myUniqueid]).then(function() {
        bootAfterHttpInit();
      }, function(err) {
        console.error('Failed httpInit:', err);
        $('#naclSpinner').hide();
        snackbarLogLong('Błąd inicjalizacji HTTP Moonlight');
      });
    }
  });
}

function onWindowLoad() {
  initSamsungKeys();
  loadProductInfos();
  loadUserData();

  var videoElement = document.getElementById('nacl_module');
  if (videoElement) {
    videoElement.addEventListener('keydown', function(event) {
      if (event.key === 'XF86Back' && isInGame) {
        sendEscapeToHost();
        videoElement.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, view: window, clientX: 0, clientY: 0 }));
      }
    });
  }
}

window.onload = onWindowLoad;

window.addEventListener('gamepadconnected', function(event) {
  console.log('%c[index.js, gamepadconnected]', 'color: #38bdf8;', event.gamepad);
});

window.addEventListener('gamepaddisconnected', function(event) {
  console.log('%c[index.js, gamepaddisconnected]', 'color: #38bdf8;', event.gamepad);
});
