/* Local PC Mockup Bridge for Moonlight Tizen Custom UI
 * Simulates Tizen APIs, WASM Module, and Moonshine host responses
 * while running the EXACT SAME platform/*.js and static/css/style.css.
 */
(function() {
  var MOCK_GAMES = [
    { id: 101, title: "Assassin's Creed Shadows", img: 'mockup-assets/ac-shadows.png' },
    { id: 102, title: 'Dawnwalker', img: 'mockup-assets/dawnwalker.png' },
    { id: 103, title: 'GTA VI / Vodka', img: 'mockup-assets/gta6.png' },
    { id: 104, title: 'Heroic Games Launcher', img: 'mockup-assets/heroic.png' },
    { id: 105, title: 'LEGO 2K Drive', img: 'mockup-assets/lego-2k-drive.png' },
    { id: 106, title: 'Lutris', img: 'mockup-assets/lutris.png' },
    { id: 107, title: 'Mario Kart 8 Deluxe', img: 'mockup-assets/mario-kart-8-deluxe.png' },
    { id: 108, title: 'Mario Kart World', img: 'mockup-assets/mario-kart-world.png' },
    { id: 109, title: 'Paw Patrol Grand Prix', img: 'mockup-assets/paw-patrol-gp.png' },
    { id: 110, title: 'Sonic Racing: CrossWorlds', img: 'mockup-assets/sonic-racing-crossworlds.png' },
    { id: 111, title: 'Spyro Reignited Trilogy', img: 'mockup-assets/spyro-reignited-trilogy.png' },
    { id: 112, title: 'Steam Big Picture', img: 'mockup-assets/steam.png' },
    { id: 113, title: 'XFCE Desktop', img: 'mockup-assets/xfce.png' }
  ];

  var DEFAULT_HOST = {
    address: '10.0.0.206',
    userEnteredAddress: '10.0.0.206',
    macAddress: 'AA:BB:CC:DD:EE:FF',
    serverUid: 'mock-moonshine-206',
    externalIP: '10.0.0.206',
    hostname: 'Moonshine',
    ppkstr: 'mock-ppk'
  };

  var mockState = {
    zeroHostMode: false,
    currentGame: 0,
    tvScaleMode: false,
    store: {
      cert: { cert: 'mock-cert', privateKey: 'mock-key' },
      defaultHostUid: 'mock-moonshine-206',
      hosts: {
        'mock-moonshine-206': DEFAULT_HOST
      },
      resolution: '3840:2160',
      frameRate: 60,
      codecVideo: '0x0101',
      bitrate: '45',
      framePacing: true,
      audioSync: true,
      HDR: false,
      remoteAudio: false,
      optimize: true
    }
  };

  window.tvKey = {
    KEY_UP: 38,
    KEY_DOWN: 40,
    KEY_LEFT: 37,
    KEY_RIGHT: 39,
    KEY_ENTER: 13,
    KEY_REMOTE_ENTER: 13,
    KEY_RETURN: 10009,
    KEY_VOLUME_UP: 447,
    KEY_VOLUME_DOWN: 448,
    KEY_VOLUME_MUTE: 449,
    KEY_RED: 403,
    KEY_GREEN: 404
  };

  window.tizen = {
    systeminfo: {
      getCapability: function(key) {
        if (key.indexOf('model_name') !== -1) return 'QE75Q74TATXXH (MOCKUP)';
        if (key.indexOf('platform.version') !== -1) return '5.5';
        return 'Mock';
      }
    },
    application: {
      getAppInfo: function() { return { version: '1.2.1-custom' }; },
      getCurrentApplication: function() {
        return {
          exit: function() {
            if (typeof snackbarLog === 'function') {
              snackbarLog('Mockup: wyjście z aplikacji Moonlight');
            }
          }
        };
      }
    },
    tvaudiocontrol: {
      setVolumeUp: function() {},
      setVolumeDown: function() {},
      setMute: function() {}
    }
  };

  window.runningOnChrome = function() { return false; };
  window.guuid = function() { return 'mock-uuid-' + Math.random().toString(16).slice(2); };
  window.generateRemoteInputKey = function() { return '00112233445566778899aabbccddeeff'; };
  window.generateRemoteInputKeyId = function() { return 12345; };
  window.getConnectedGamepadMask = function() { return 1; };
  window.findNvService = function() {};

  function showMockStreamOverlay(info) {
    var ov = document.getElementById('mock-stream-overlay');
    if (!ov) return;
    document.getElementById('mock-stream-meta').textContent = info;
    ov.style.display = 'flex';
  }

  function hideMockStreamOverlay() {
    var ov = document.getElementById('mock-stream-overlay');
    if (ov) ov.style.display = 'none';
  }

  window.Module = {
    makeCert: function() { return { type: 'resolve', ret: { cert: 'mock-cert', privateKey: 'mock-key' } }; },
    httpInit: function() { return { type: 'resolve', ret: true }; },
    startStream: function(host, width, height, fps, bitrate, rikey, rikeyid, av, gv, url, fp, as, hdr, codec) {
      showMockStreamOverlay(width + 'x' + height + ' @ ' + fps + ' FPS · ' + (parseInt(bitrate, 10) / 1000) + ' Mbps · ' + codec);
      setTimeout(function() {
        if (typeof window.handleMessage === 'function') {
          window.handleMessage('Connection Established');
        }
      }, 250);
      return { type: 'resolve', ret: true };
    },
    stopStream: function() {
      hideMockStreamOverlay();
      if (typeof window.handleMessage === 'function') {
        window.handleMessage('streamTerminated: 0');
      }
      return { type: 'resolve', ret: true };
    },
    sendLiSendKeyboardEvent: function() {},
    wakeOnLan: function(id) {
      setTimeout(function() { handlePromiseMessage(id, 'resolve', true); }, 50);
    },
    pair: function(id) {
      setTimeout(function() { handlePromiseMessage(id, 'resolve', 'mock-ppk'); }, 400);
    },
    STUN: function(id) {
      setTimeout(function() { handlePromiseMessage(id, 'resolve', '10.0.0.206'); }, 50);
    },
    openUrl: function(id) {
      setTimeout(function() { handlePromiseMessage(id, 'resolve', '<root status_code="200"></root>'); }, 50);
    }
  };

  window.NvHTTP = function(address, clientUid, userEnteredAddress, macAddress) {
    this.address = address || '10.0.0.206';
    this.userEnteredAddress = userEnteredAddress || this.address;
    this.macAddress = macAddress || 'AA:BB:CC:DD:EE:FF';
    this.ppkstr = null;
    this.paired = false;
    this.online = true;
    this.currentGame = mockState.currentGame;
    this.serverUid = 'mock-moonshine-206';
    this.hostname = 'Moonshine';
    this.appVersion = '7.1.431.-1';
    this.serverMajorVersion = 7;
    this.serverCodecSupportMode = '2032385';
    this._memCachedApplist = MOCK_GAMES.map(function(g) { return { id: g.id, title: g.title }; });
  };

  window.NvHTTP.prototype = {
    refreshServerInfo: function() {
      this.online = true;
      this.paired = Boolean(this.ppkstr);
      this.currentGame = mockState.currentGame;
      return Promise.resolve(true);
    },
    refreshServerInfoAtAddress: function(addr) {
      this.address = addr || '10.0.0.206';
      this.online = true;
      return Promise.resolve(true);
    },
    pollServer: function(cb) {
      this.online = true;
      this.paired = Boolean(this.ppkstr);
      this.currentGame = mockState.currentGame;
      if (cb) setTimeout(function() { cb(this); }.bind(this), 60);
    },
    getAppList: function() {
      return Promise.resolve(this._memCachedApplist.slice());
    },
    getAppListWithCacheFlush: function() {
      return Promise.resolve(this._memCachedApplist.slice());
    },
    getAppById: function(id) {
      for (var i = 0; i < MOCK_GAMES.length; i++) {
        if (MOCK_GAMES[i].id == id) {
          return Promise.resolve({ id: MOCK_GAMES[i].id, title: MOCK_GAMES[i].title });
        }
      }
      return Promise.resolve(null);
    },
    getBoxArt: function(id) {
      for (var i = 0; i < MOCK_GAMES.length; i++) {
        if (MOCK_GAMES[i].id == id) {
          return Promise.resolve(MOCK_GAMES[i].img);
        }
      }
      return Promise.reject('not found');
    },
    purgeBoxArt: function() { return Promise.resolve(); },
    launchApp: function(appId) {
      mockState.currentGame = appId;
      this.currentGame = appId;
      return Promise.resolve('<root status_code="200"><sessionUrl0>rtsp://10.0.0.206:48010</sessionUrl0></root>');
    },
    resumeApp: function() {
      return Promise.resolve('<root status_code="200"><sessionUrl0>rtsp://10.0.0.206:48010</sessionUrl0></root>');
    },
    quitApp: function() {
      mockState.currentGame = 0;
      this.currentGame = 0;
      return Promise.resolve('<root status_code="200"><cancel>1</cancel></root>');
    },
    pair: function() {
      this.ppkstr = 'mock-ppk';
      this.paired = true;
      return Promise.resolve(true);
    },
    updateExternalAddressIP4: function() { return Promise.resolve(); },
    sendWOL: function() {
      if (typeof snackbarLogLong === 'function') {
        snackbarLogLong('Mockup: wysłano Wake-on-LAN do ' + this.hostname);
      }
      return Promise.resolve();
    }
  };

  window.platformOnLoad = function(handler) {
    window.addEventListener('keydown', function(e) {
      var tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' && e.target.type === 'text' && e.key !== 'Escape' && e.key !== 'Enter') {
        return;
      }
      var mapped = null;
      if (e.key === 'ArrowUp') mapped = tvKey.KEY_UP;
      else if (e.key === 'ArrowDown') mapped = tvKey.KEY_DOWN;
      else if (e.key === 'ArrowLeft') mapped = tvKey.KEY_LEFT;
      else if (e.key === 'ArrowRight') mapped = tvKey.KEY_RIGHT;
      else if (e.key === 'Enter') mapped = tvKey.KEY_ENTER;
      else if (e.key === 'Escape' || e.key === 'Backspace') mapped = tvKey.KEY_RETURN;
      else if (e.key === 'r' || e.key === 'R') mapped = tvKey.KEY_RED;
      if (mapped !== null) {
        e.preventDefault();
        handler.onKeydownListener({
          keyCode: mapped,
          preventDefault: function() { e.preventDefault(); }
        });
      }
    });
  };

  window.addEventListener('DOMContentLoaded', function() {
    // Override IndexedDB helpers with in-memory store for file:/// safety
    window.openIndexDB = function(cb) { if (cb) cb(); };
    window.getData = function(key, cb) {
      var obj = {};
      obj[key] = mockState.store.hasOwnProperty(key) ? mockState.store[key] : null;
      cb(obj);
    };
    window.storeData = function(key, data, cb) {
      mockState.store[key] = data;
      if (cb) cb();
    };

    if (typeof window.attachListeners === 'function') {
      window.attachListeners();
    }
    setTimeout(function() {
      if (typeof window.moduleDidLoad === 'function') {
        window.moduleDidLoad();
      }
    }, 80);

    // Wire Mockup Control Bar buttons
    var btnSimGame = document.getElementById('mockBtnSimGame');
    if (btnSimGame) {
      btnSimGame.addEventListener('click', function() {
        mockState.currentGame = 108; // Mario Kart World
        if (window.api) {
          window.api.currentGame = 108;
          window.updateRunningGameUI(window.api);
          if (typeof snackbarLog === 'function') {
            snackbarLog('Symulacja: Mario Kart World działa w tle');
          }
        }
      });
    }

    var btnExitStream = document.getElementById('mockBtnExitStream');
    if (btnExitStream) {
      btnExitStream.addEventListener('click', function() {
        if (window.isInGame) {
          window.Module.stopStream();
        } else if (window.api && mockState.currentGame !== 0) {
          window.stopGameWithConfirmation(true);
        } else if (typeof snackbarLog === 'function') {
          snackbarLog('Najpierw uruchom grę lub kliknij „Symuluj aktywną grę”');
        }
      });
    }

    var btnToggleHosts = document.getElementById('mockBtnToggleHosts');
    if (btnToggleHosts) {
      btnToggleHosts.addEventListener('click', function() {
        mockState.zeroHostMode = !mockState.zeroHostMode;
        if (mockState.zeroHostMode) {
          mockState.store.hosts = {};
          mockState.store.defaultHostUid = null;
          window.hosts = {};
          window.api = null;
          window.defaultHostUid = null;
          Array.from(document.querySelectorAll('#host-grid .host-card:not(#addHostCell)')).forEach(function(el) {
            el.parentNode.removeChild(el);
          });
          window.showHostsMode();
          window.Navigation.resetTo(window.Views.Hosts);
          btnToggleHosts.textContent = 'Przywróć 1 hosta';
        } else {
          mockState.store.hosts = { 'mock-moonshine-206': DEFAULT_HOST };
          mockState.store.defaultHostUid = 'mock-moonshine-206';
          window.bootAfterHttpInit();
          btnToggleHosts.textContent = 'Tryb 0 hostów';
        }
      });
    }

    var btnScale = document.getElementById('mockBtnScale');
    if (btnScale) {
      btnScale.addEventListener('click', function() {
        mockState.tvScaleMode = !mockState.tvScaleMode;
        var shell = document.querySelector('.app-shell');
        if (mockState.tvScaleMode) {
          var s = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
          shell.style.width = '1920px';
          shell.style.height = '1080px';
          shell.style.transformOrigin = 'top left';
          shell.style.transform = 'scale(' + s + ')';
          btnScale.textContent = 'Tryb: dopasuj okno';
        } else {
          shell.style.width = '100%';
          shell.style.height = '100%';
          shell.style.transform = '';
          btnScale.textContent = 'Skala TV 1920×1080';
        }
      });
    }
  });
})();
