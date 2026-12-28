/* eslint-disable */

var SyncFunctions = {
  'makeCert': function() { return Module.makeCert.apply(Module, arguments); },
  'httpInit': function() { return Module.httpInit.apply(Module, arguments); },
  'startRequest': function() { return Module.startStream.apply(Module, arguments); },
  'stopRequest': function() { return Module.stopStream.apply(Module, arguments); }
};

var AsyncFunctions = {
  'openUrl': function() { return Module.openUrl.apply(Module, arguments); },
  'STUN': function() { return Module.STUN.apply(Module, arguments); },
  'pair': function() { return Module.pair.apply(Module, arguments); },
  'wakeOnLan': function() { return Module.wakeOnLan.apply(Module, arguments); }
};

var callbacks = {};
var callbacks_ids = 1;

var sendMessage = function(method, params) {
  if (!params) {
    params = [];
  }
  if (SyncFunctions[method]) {
    return new Promise(function(resolve, reject) {
      var ret = SyncFunctions[method].apply(null, params);
      if (ret.type === 'resolve') {
        resolve(ret.ret);
      } else {
        reject(ret.ret);
      }
    });
  } else {
    return new Promise(function(resolve, reject) {
      var id = callbacks_ids++;
      callbacks[id] = {
        resolve: resolve,
        reject: reject
      };
      var args = [id].concat(params);
      AsyncFunctions[method].apply(null, args);
    });
  }
};

var handlePromiseMessage = function(callbackId, type, msg) {
  if (callbacks[callbackId]) {
    callbacks[callbackId][type](msg);
    delete callbacks[callbackId];
  }
};

function handleMessage(msg) {
  console.log('%c[messages.js, handleMessage]', 'color:gray;', 'Message data: ', msg);
  if (msg.indexOf('streamTerminated: ') === 0) {
    if (runningOnChrome()) {
      chrome.power.releaseKeepAwake();
    }

    document.body.classList.remove('streaming');
    $('#nacl_module').css('display', 'none');
    $('#loadingSpinner').css('display', 'none');
    isInGame = false;

    var errorCode = parseInt(msg.replace('streamTerminated: ', ''), 10);
    if (errorCode !== 0) {
      snackbarLogLong('Połączenie zostało przerwane');
    }

    if (api && api.paired) {
      api.refreshServerInfo().then(function() {
        showApps(api);
        Navigation.resetTo(Views.Apps);
        if (api.currentGame !== 0) {
          stopGameWithConfirmation(true);
        }
      }, function() {
        showApps(api);
        Navigation.resetTo(Views.Apps);
      });
    } else {
      showHostsMode();
      Navigation.resetTo(Views.Hosts);
    }
  } else if (msg === 'Connection Established') {
    $('#loadingSpinner').css('display', 'none');
    document.body.classList.add('streaming');
    $('#nacl_module').css('display', 'block');
    $('#nacl_module').focus();

    if (runningOnChrome()) {
      chrome.power.requestKeepAwake('display');
    }
  } else if (msg.indexOf('ProgressMsg: ') === 0) {
    $('#loadingMessage').text(msg.replace('ProgressMsg: ', ''));
  } else if (msg.indexOf('TransientMsg: ') === 0) {
    snackbarLog(msg.replace('TransientMsg: ', ''));
  } else if (msg.indexOf('DialogMsg: ') === 0) {
    snackbarLogLong(msg.replace('DialogMsg: ', ''));
  } else if (msg === 'displayVideo') {
    $('#listener').addClass('fullscreen');
  } else if (msg.indexOf('mouseEmulation enabled') === 0) {
    snackbarLogLong('Emulacja myszy włączona');
  } else if (msg.indexOf('mouseEmulation disabled') === 0) {
    snackbarLogLong('Emulacja myszy wyłączona');
  } else if (msg.indexOf('controllerRumble: ') === 0) {
    var eventData = msg.split(' ')[1].split(',');
    var gamepadIdx = parseInt(eventData[0], 10);
    var weakMagnitude = parseFloat(eventData[1]);
    var strongMagnitude = parseFloat(eventData[2]);

    var gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
    var gamepad = gamepads[gamepadIdx];

    if (gamepad && gamepad.vibrationActuator) {
      gamepad.vibrationActuator.playEffect('dual-rumble', {
        startDelay: 0,
        duration: 200,
        weakMagnitude: weakMagnitude,
        strongMagnitude: strongMagnitude
      });
    }
  }
}
