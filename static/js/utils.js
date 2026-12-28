function runningOnChrome() {
  try {
    if (chrome) {
      return true;
    }
  } catch (e) {}

  return false;
}

function guuid() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    var r = Math.random() * 16 | 0,
      v = c == 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

function uniqueid() {
  return 'xxxxxxxxxxxxxxxx'.replace(/[x]/g, function(c) {
    var r = Math.random() * 16 | 0;
    return r.toString(16);
  });
}

function generateRemoteInputKey() {
  var array = new Uint8Array(16);
  window.crypto.getRandomValues(array);
  return Array.from(array, function(byte) {
    return ('0' + (byte & 0xFF).toString(16)).slice(-2);
  }).join('');
}

function generateRemoteInputKeyId() {
  // Value must be signed 32-bit int for correct behavior
  var array = new Int32Array(1);
  window.crypto.getRandomValues(array);
  return array[0];
}

// Based on OpenBSD arc4random_uniform()
function cryptoRand(upper_bound) {
  var min = (Math.pow(2, 32) - upper_bound) % upper_bound;
  var array = new Uint32Array(1);

  do {
    window.crypto.getRandomValues(array);
  } while (array[0] < min);

  return array[0] % upper_bound;
}

function getConnectedGamepadMask() {
  var count = 0;
  var mask = 0;
  var gamepads = navigator.getGamepads ? navigator.getGamepads() : [];

  for (var i = 0; i < gamepads.length; i++) {
    var gamepad = gamepads[i];
    if (gamepad) {
      // See logic in gamepad.cpp
      // These must stay in sync!

      if (!gamepad.connected) {
        continue;
      }

      if (gamepad.timestamp == 0) {
        continue;
      }

      mask |= 1 << count++;
    }
  }

  console.log('%c[utils.js, getConnectedGamepadMask]', 'color:gray;', 'Detected ' + count + ' gamepads');
  return mask;
}

String.prototype.toHex = function() {
  var hex = '';
  for (var i = 0; i < this.length; i++) {
    hex += '' + this.charCodeAt(i).toString(16);
  }
  return hex;
};

function NvHTTP(address, clientUid, userEnteredAddress, macAddress) {
  if (typeof userEnteredAddress === 'undefined') {
    userEnteredAddress = '';
  }
  console.log('%c[utils.js, NvHTTP Object]', 'color: gray;', this);
  this.address = address;
  this.macAddress = macAddress;
  this.ppkstr = null;
  this.paired = false;
  this.currentGame = 0;
  this.serverMajorVersion = 0;
  this.appVersion = '';
  this.clientUid = clientUid;
  this._pollCount = 0;
  this._consecutivePollFailures = 0;
  this.online = false;

  this.userEnteredAddress = userEnteredAddress;
  this.serverUid = '';
  this.gfeVersion = '';
  this.supportedDisplayModes = {};
  this.gputype = '';
  this.numofapps = 0;
  this.hostname = address;
  this.externalIP = '';
  this._pollCompletionCallbacks = [];
  this._baseUrlHttps = 'https://' + address + ':47984';
  this._baseUrlHttp = 'http://' + address + ':47989';

  _self = this;
}

function _arrayBufferToBase64(buffer) {
  var binary = '';
  var bytes = new Uint8Array(buffer);
  var len = bytes.byteLength;
  for (var i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

function _base64ToArrayBuffer(base64) {
  var binary_string = window.atob(base64);
  var len = binary_string.length;
  var bytes = new Uint8Array(len);
  for (var i = 0; i < len; i++) {
    bytes[i] = binary_string.charCodeAt(i);
  }
  return bytes.buffer;
}

NvHTTP.prototype = {
  refreshServerInfo: function() {
    if (this.ppkstr == null) {
      return sendMessage('openUrl', [this._baseUrlHttp + '/serverinfo?' + this._buildUidStr(), this.ppkstr, false]).then(function(retHttp) {
        this._parseServerInfo(retHttp);
      }.bind(this));
    }

    // try HTTPS first
    return sendMessage('openUrl', [this._baseUrlHttps + '/serverinfo?' + this._buildUidStr(), this.ppkstr, false]).then(function(ret) {
      if (!this._parseServerInfo(ret)) {
        return sendMessage('openUrl', [this._baseUrlHttp + '/serverinfo?' + this._buildUidStr(), this.ppkstr, false]).then(function(retHttp) {
          this._parseServerInfo(retHttp);
        }.bind(this));
      }
    }.bind(this),
    function(error) {
      if (error == -100) {
        console.warn('%c[utils.js, refreshServerInfo]', 'color: gray;', 'Certificate mismatch. Retrying over HTTP', this);
        return sendMessage('openUrl', [this._baseUrlHttp + '/serverinfo?' + this._buildUidStr(), this.ppkstr, false]).then(function(retHttp) {
          this._parseServerInfo(retHttp);
        }.bind(this));
      }
      return Promise.reject(error);
    }.bind(this));
  },

  refreshServerInfoAtAddress: function(givenAddress) {
    if (!givenAddress) {
      return Promise.reject('Empty address');
    }
    if (this.ppkstr == null) {
      return sendMessage('openUrl', ['http://' + givenAddress + ':47989' + '/serverinfo?' + this._buildUidStr(), this.ppkstr, false]).then(function(retHttp) {
        return this._parseServerInfo(retHttp);
      }.bind(this));
    }

    return sendMessage('openUrl', ['https://' + givenAddress + ':47984' + '/serverinfo?' + this._buildUidStr(), this.ppkstr, false]).then(function(ret) {
      if (!this._parseServerInfo(ret)) {
        console.log('%c[utils.js, refreshServerInfoAtAddress]', 'color: gray;', 'Failed to parse serverinfo from HTTPS, falling back to HTTP');
        return sendMessage('openUrl', ['http://' + givenAddress + ':47989' + '/serverinfo?' + this._buildUidStr(), this.ppkstr, false]).then(function(retHttp) {
          return this._parseServerInfo(retHttp);
        }.bind(this));
      }
      return true;
    }.bind(this),
    function(error) {
      if (error == -100) {
        console.warn('%c[utils.js, refreshServerInfoAtAddress]', 'color: gray;', 'Certificate mismatch. Retrying over HTTP', this);
        return sendMessage('openUrl', ['http://' + givenAddress + ':47989' + '/serverinfo?' + this._buildUidStr(), this.ppkstr, false]).then(function(retHttp) {
          return this._parseServerInfo(retHttp);
        }.bind(this));
      }
      return Promise.reject(error);
    }.bind(this));
  },

  pollServer: function(onComplete) {
    this._pollCompletionCallbacks.push(onComplete);

    if (this._pollCompletionCallbacks.length > 1) {
      return;
    }

    this.selectServerAddress(function(successfulAddress) {
      this.address = successfulAddress;
      this._baseUrlHttps = 'https://' + successfulAddress + ':47984';
      this._baseUrlHttp = 'http://' + successfulAddress + ':47989';

      if (this.paired && this._pollCount++ % 10 == 1) {
        this.getAppListWithCacheFlush();
        if (typeof updateMacAddress === 'function') {
          updateMacAddress(this);
        }
      }

      this._consecutivePollFailures = 0;
      this.online = true;

      var completion;
      while ((completion = this._pollCompletionCallbacks.pop())) {
        completion(this);
      }
    }.bind(this), function() {
      if (++this._consecutivePollFailures >= 2) {
        this.online = false;
      }

      var completion;
      while ((completion = this._pollCompletionCallbacks.pop())) {
        completion(this);
      }
    }.bind(this));
  },

  selectServerAddress: function(onSuccess, onFailure) {
    this.refreshServerInfoAtAddress(this.address).then(function() {
      onSuccess(this.address);
    }.bind(this), function() {
      this.refreshServerInfoAtAddress(this.hostname + '.local').then(function() {
        onSuccess(this.hostname + '.local');
      }.bind(this), function() {
        this.refreshServerInfoAtAddress(this.externalIP).then(function() {
          onSuccess(this.externalIP);
        }.bind(this), function() {
          this.refreshServerInfoAtAddress(this.userEnteredAddress).then(function() {
            onSuccess(this.userEnteredAddress);
          }.bind(this), function() {
            console.warn('%c[utils.js, selectServerAddress]', 'color: gray;', 'Failed to contact host ' + this.hostname, this);
            onFailure();
          }.bind(this));
        }.bind(this));
      }.bind(this));
    }.bind(this));
  },

  toString: function() {
    var string = '';
    string += 'server address: ' + this.address + '\r\n';
    string += 'server UID: ' + this.serverUid + '\r\n';
    string += 'mac address: ' + this.macAddress + '\r\n';
    string += 'is paired: ' + this.paired + '\r\n';
    string += 'current game: ' + this.currentGame + '\r\n';
    string += 'server major version: ' + this.serverMajorVersion + '\r\n';
    string += 'appversion: ' + this.appVersion + '\r\n';
    string += 'GFE version: ' + this.gfeVersion + '\r\n';
    string += 'gpu type: ' + this.gputype + '\r\n';
    string += 'number of apps: ' + this.numofapps + '\r\n';
    return string;
  },

  _parseServerInfo: function(xmlStr) {
    var $xml = this._parseXML(xmlStr);
    var $root = $xml.find('root');

    if ($root.attr('status_code') != 200) {
      return false;
    }

    if (this.serverUid != $root.find('uniqueid').text().trim() && this.serverUid != '') {
      return false;
    }

    this.paired = $root.find('PairStatus').text().trim() == 1;
    this.currentGame = parseInt($root.find('currentgame').text().trim(), 10) || 0;
    this.appVersion = $root.find('appversion').text().trim();
    this.serverMajorVersion = parseInt(this.appVersion.substring(0, 1), 10);
    this.serverUid = $root.find('uniqueid').text().trim();
    this.hostname = $root.find('hostname').text().trim();
    this.macAddress = $root.find('mac').text().trim();
    this.serverCodecSupportMode = $root.find('ServerCodecModeSupport').text().trim();

    var externIP = $root.find('ExternalIP').text().trim();
    if (externIP) {
      this.externalIP = externIP;
    }

    try {
      this.gfeVersion = $root.find('GfeVersion').text().trim();
      this.gputype = $root.find('gputype').text().trim();
      this.numofapps = $root.find('numofapps').text().trim();
      $root.find('DisplayMode').each(function(index, value) {
        var yres = parseInt($(value).find('Height').text());
        var xres = parseInt($(value).find('Width').text());
        var fps = parseInt($(value).find('RefreshRate').text());
        if (!this.supportedDisplayModes[yres + ':' + xres]) {
          this.supportedDisplayModes[yres + ':' + xres] = [];
        }
        if (this.supportedDisplayModes[yres + ':' + xres].indexOf(fps) === -1) {
          this.supportedDisplayModes[yres + ':' + xres].push(fps);
        }
      }.bind(this));
    } catch (err) {
      // ignore optional fields
    }

    // Force currentGame to 0 if server is not busy
    if (!$root.find('state').text().trim().endsWith('_SERVER_BUSY')) {
      this.currentGame = 0;
    }

    return true;
  },

  getAppById: function(appId) {
    return this.getAppList().then(function(list) {
      var retApp = null;
      list.some(function(app) {
        if (app.id == appId) {
          retApp = app;
          return true;
        }
        return false;
      });
      return retApp;
    });
  },

  getAppByName: function(appName) {
    return this.getAppList().then(function(list) {
      var retApp = null;
      list.some(function(app) {
        if (app.title == appName) {
          retApp = app;
          return true;
        }
        return false;
      });
      return retApp;
    });
  },

  getAppListWithCacheFlush: function() {
    return sendMessage('openUrl', [this._baseUrlHttps + '/applist?' + this._buildUidStr(), this.ppkstr, false]).then(function(ret) {
      var $xml = this._parseXML(ret);
      var $root = $xml.find('root');

      if ($root.attr('status_code') != 200) {
        console.error('%c[utils.js, getAppListWithCacheFlush]', 'color: gray;', 'Applist request failed', $root.attr('status_code'));
        return [];
      }

      var rootElement = $xml.find('root')[0];
      var appElements = rootElement.getElementsByTagName('App');
      var appList = [];

      for (var i = 0, len = appElements.length; i < len; i++) {
        appList.push({
          title: appElements[i].getElementsByTagName('AppTitle')[0].textContent.trim(),
          id: parseInt(appElements[i].getElementsByTagName('ID')[0].textContent.trim(), 10)
        });
      }

      this._memCachedApplist = appList;
      return appList;
    }.bind(this));
  },

  getAppList: function() {
    if (this._memCachedApplist) {
      return Promise.resolve(this._memCachedApplist);
    }
    return this.getAppListWithCacheFlush();
  },

  getBoxArt: function(appId) {
    return new Promise(function(resolve, reject) {
      var boxArtFileName = 'boxart-' + appId;
      var boxArtDir = 'wgt-private/' + this.hostname;
      try {
        var fileHandleRead = tizen.filesystem.openFile(boxArtDir + '/' + boxArtFileName, 'r');
        var fileContentInBlob = fileHandleRead.readBlob();
        fileHandleRead.close();

        var reader = new FileReader();
        reader.onloadend = function() {
          resolve(reader.result);
        };
        reader.readAsDataURL(fileContentInBlob);
      } catch (e) {
        sendMessage('openUrl', [
          this._baseUrlHttps +
          '/appasset?' + this._buildUidStr() +
          '&appid=' + appId +
          '&AssetType=2&AssetIdx=0',
          this.ppkstr,
          true
        ]).then(function(boxArtBuffer) {
          var reader = new FileReader();
          reader.onloadend = function() {
            var dataUrl = reader.result;
            try {
              var fileHandleWrite = tizen.filesystem.openFile(boxArtDir + '/' + boxArtFileName, 'w');
              fileHandleWrite.writeData(boxArtBuffer);
              fileHandleWrite.close();
            } catch (writeError) {
              console.warn('%c[utils.js, getBoxArt]', 'color: gray;', 'Failed to cache box art, using in-memory copy:', writeError);
            }
            resolve(dataUrl);
          };
          var blob = new Blob([boxArtBuffer], { type: 'image/png' });
          reader.readAsDataURL(blob);
        }.bind(this), function(error) {
          console.error('%c[utils.js, getBoxArt]', 'color: gray;', 'Box-art request failed!', error);
          reject(error);
        }.bind(this));
      }
    }.bind(this));
  },

  purgeBoxArt: function() {
    return new Promise(function(resolve) {
      var boxArtDir = 'wgt-private/' + this.hostname;
      try {
        tizen.filesystem.deleteDirectory(boxArtDir);
        console.log('%c[utils.js, purgeBoxArt]', 'color: gray;', 'Purged box art dir:', boxArtDir);
      } catch (e) {
        console.warn('%c[utils.js, purgeBoxArt]', 'color: gray;', 'Nothing to purge or delete failed:', e);
      }
      resolve();
    }.bind(this));
  },

  launchApp: function(appId, mode, sops, rikey, rikeyid, localAudio, surroundAudioInfo, gamepadMask) {
    return sendMessage('openUrl', [
      this._baseUrlHttps +
      '/launch?' + this._buildUidStr() +
      '&appid=' + appId +
      '&mode=' + mode +
      '&additionalStates=1&sops=' + sops +
      '&rikey=' + rikey +
      '&rikeyid=' + rikeyid +
      '&localAudioPlayMode=' + localAudio +
      '&surroundAudioInfo=' + surroundAudioInfo +
      '&remoteControllersBitmap=' + gamepadMask +
      '&gcmap=' + gamepadMask,
      this.ppkstr,
      false
    ]);
  },

  resumeApp: function(rikey, rikeyid, surroundAudioInfo) {
    return sendMessage('openUrl', [
      this._baseUrlHttps +
      '/resume?' + this._buildUidStr() +
      '&rikey=' + rikey +
      '&rikeyid=' + rikeyid +
      '&surroundAudioInfo=' + surroundAudioInfo,
      this.ppkstr,
      false
    ]);
  },

  quitApp: function() {
    return sendMessage('openUrl', [this._baseUrlHttps + '/cancel?' + this._buildUidStr(), this.ppkstr, false])
      .then(function(res) {
        return this.refreshServerInfo().then(function() { return res; }, function() { return res; });
      }.bind(this));
  },

  updateExternalAddressIP4: function() {
    console.log('%c[utils.js, updateExternalAddressIP4]', 'color: gray;', 'Finding external IPv4 address for ' + this.hostname);
    return sendMessage('STUN').then(function(addr) {
      if (addr) {
        this.externalIP = addr;
      }
    }.bind(this));
  },

  pair: function(randomNumber) {
    return this.refreshServerInfo().then(function() {
      if (this.paired && this.ppkstr) {
        return true;
      }

      return sendMessage('pair', [this.serverMajorVersion.toString(), this.address, randomNumber]).then(function(ppkstr) {
        this.ppkstr = ppkstr;
        return sendMessage('openUrl', [this._baseUrlHttps + '/pair?uniqueid=' + this.clientUid + '&devicename=roth&updateState=1&phrase=pairchallenge', this.ppkstr, false]).then(function(ret) {
          var $xml = this._parseXML(ret);
          this.paired = $xml.find('paired').html() == '1';
          return this.paired;
        }.bind(this));
      }.bind(this));
    }.bind(this));
  },

  _buildUidStr: function() {
    return 'uniqueid=' + this.clientUid + '&uuid=' + guuid();
  },

  _parseXML: function(xmlData) {
    return $($.parseXML(xmlData.toString()));
  },

  sendWOL: function() {
    snackbarLogLong('Wysyłanie sygnału Wake-on-LAN do ' + this.hostname + ' (' + this.macAddress + ')');
    return sendMessage('wakeOnLan', [this.macAddress]);
  }
};
