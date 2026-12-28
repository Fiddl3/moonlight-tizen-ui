var hoveredClassName = 'hovered';
var gameCard = null;

function isElementVisible(el) {
  if (!el) {
    return false;
  }
  return el.offsetParent !== null;
}

function getEl(value) {
  return typeof value === 'string' ? document.getElementById(value) : value;
}

function scrollGameCardIntoView(el) {
  var scroller = document.getElementById('main-content');
  var cards = getVisibleGameCards();
  if (!scroller || cards.length === 0) {
    return;
  }
  var idx = cards.indexOf(el);
  var perRow = getCardsPerRow(cards);
  var targetTop = null;
  if (idx !== -1) {
    var currentRow = Math.floor(idx / perRow);
    var lastRow = Math.floor((cards.length - 1) / perRow);
    if (currentRow === 0) {
      targetTop = 0;
    } else if (currentRow === lastRow) {
      targetTop = scroller.scrollHeight;
    }
  }
  if (targetTop !== null) {
    try {
      scroller.scrollTo({ top: targetTop, behavior: 'smooth' });
    } catch (e) {
      scroller.scrollTop = targetTop;
    }
    return;
  }
  if (typeof el.scrollIntoView === 'function') {
    try {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (e) {
      el.scrollIntoView(false);
    }
  }
}

function mark(value) {
  var element = getEl(value);
  if (element) {
    element.classList.add(hoveredClassName);
    if (typeof element.focus === 'function') {
      try {
        element.focus({ preventScroll: true });
      } catch (e) {
        element.focus();
      }
    }
    if (element.classList && element.classList.contains('game-container')) {
      scrollGameCardIntoView(element);
    } else if (typeof element.scrollIntoView === 'function') {
      try {
        element.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } catch (e) {
        element.scrollIntoView(false);
      }
    }
  }
}

function unmark(value) {
  var element = getEl(value);
  if (element) {
    element.classList.remove(hoveredClassName);
    if (typeof element.blur === 'function') {
      element.blur();
    }
  }
}

function ListView(func) {
  this.index = 0;
  this.func = func;
}

ListView.prototype.getItems = function() {
  var items = this.func();
  if (!items) {
    return [];
  }
  return Array.from(items).filter(function(item) {
    return Boolean(getEl(item));
  });
};

ListView.prototype.setIndex = function(i) {
  var array = this.getItems();
  if (array.length === 0) {
    this.index = 0;
    return;
  }
  this.index = Math.max(0, Math.min(i, array.length - 1));
};

ListView.prototype.clamp = function() {
  var array = this.getItems();
  if (array.length === 0) {
    this.index = 0;
  } else if (this.index >= array.length) {
    this.index = array.length - 1;
  } else if (this.index < 0) {
    this.index = 0;
  }
  return array;
};

ListView.prototype.prev = function() {
  var array = this.clamp();
  if (array.length === 0) {
    return null;
  }
  unmark(array[this.index]);
  this.index = (this.index - 1 + array.length) % array.length;
  mark(array[this.index]);
  return array[this.index];
};

ListView.prototype.next = function() {
  var array = this.clamp();
  if (array.length === 0) {
    return null;
  }
  unmark(array[this.index]);
  this.index = (this.index + 1) % array.length;
  mark(array[this.index]);
  return array[this.index];
};

ListView.prototype.current = function() {
  var array = this.clamp();
  if (array.length === 0) {
    return null;
  }
  return array[this.index];
};

function adjustIpPartValue(increment) {
  var currentId = this.view.current();
  if (currentId && currentId.indexOf('ipPart') === 0) {
    var digitElement = document.getElementById(currentId);
    var currentValue = parseInt(digitElement.value, 10);
    currentValue = (currentValue + increment + 256) % 256;
    digitElement.value = currentValue;
  }
}

function getVisibleGameCards() {
  var grid = document.getElementById('game-grid');
  if (!grid) {
    return [];
  }
  return Array.from(grid.querySelectorAll('.game-container'));
}

function getCardsPerRow(cards) {
  if (!cards || cards.length < 2) {
    return 1;
  }
  var firstTop = cards[0].offsetTop;
  var count = 1;
  for (var i = 1; i < cards.length; i++) {
    if (Math.abs(cards[i].offsetTop - firstTop) < 5) {
      count++;
    } else {
      break;
    }
  }
  return count;
}

function focusGameCard(el) {
  if (!el) {
    return;
  }
  if (gameCard && gameCard !== el) {
    unmark(gameCard);
  }
  gameCard = el;
  mark(gameCard);
}

function getCurrentPageView() {
  if (isElementVisible(document.getElementById('settings-page'))) {
    return Views.Settings;
  }
  if (isElementVisible(document.getElementById('hosts-page'))) {
    return Views.Hosts;
  }
  return Views.Apps;
}

var Views = {
  TopNav: {
    view: new ListView(function() {
      var ids = ['backIcon', 'quitCurrentApp', 'refreshAppsBtn', 'openSettingsBtn'];
      return ids.filter(function(id) {
        return isElementVisible(document.getElementById(id));
      });
    }),
    left: function() { this.view.prev(); },
    right: function() { this.view.next(); },
    down: function() {
      Navigation.change(getCurrentPageView());
    },
    accept: function() {
      var el = getEl(this.view.current());
      if (el) {
        el.click();
      }
    },
    back: function() {
      if (isElementVisible(document.getElementById('settings-page'))) {
        closeSettingsPage();
      } else if (isElementVisible(document.getElementById('hosts-page')) && api && api.paired) {
        showApps(api);
        Navigation.resetTo(Views.Apps);
      } else {
        showTerminateMoonlightDialog();
      }
    },
    enter: function() {
      var items = this.view.getItems();
      if (items.length > 0 && this.view.index >= items.length) {
        this.view.setIndex(items.length - 1);
      }
      mark(this.view.current());
    },
    leave: function() { unmark(this.view.current()); }
  },

  Apps: {
    up: function() {
      var cards = getVisibleGameCards();
      if (cards.length === 0) {
        Navigation.change(Views.TopNav);
        return;
      }
      var idx = cards.indexOf(gameCard);
      if (idx === -1) {
        idx = 0;
      }
      var perRow = getCardsPerRow(cards);
      if (idx >= perRow) {
        focusGameCard(cards[idx - perRow]);
      } else {
        Navigation.change(Views.TopNav);
      }
    },
    down: function() {
      var cards = getVisibleGameCards();
      if (cards.length === 0) {
        return;
      }
      var idx = cards.indexOf(gameCard);
      if (idx === -1) {
        focusGameCard(cards[0]);
        return;
      }
      var perRow = getCardsPerRow(cards);
      var currentRow = Math.floor(idx / perRow);
      var lastRow = Math.floor((cards.length - 1) / perRow);
      if (idx + perRow < cards.length) {
        focusGameCard(cards[idx + perRow]);
      } else if (currentRow < lastRow) {
        focusGameCard(cards[cards.length - 1]);
      }
    },
    left: function() {
      var cards = getVisibleGameCards();
      if (cards.length === 0) {
        return;
      }
      var idx = cards.indexOf(gameCard);
      if (idx > 0) {
        focusGameCard(cards[idx - 1]);
      }
    },
    right: function() {
      var cards = getVisibleGameCards();
      if (cards.length === 0) {
        return;
      }
      var idx = cards.indexOf(gameCard);
      if (idx === -1) {
        focusGameCard(cards[0]);
      } else if (idx < cards.length - 1) {
        focusGameCard(cards[idx + 1]);
      }
    },
    accept: function() {
      if (gameCard && isElementVisible(gameCard)) {
        gameCard.click();
      }
    },
    back: function() {
      showTerminateMoonlightDialog();
    },
    enter: function() {
      var cards = getVisibleGameCards();
      if (cards.length > 0) {
        if (!gameCard || cards.indexOf(gameCard) === -1) {
          gameCard = cards[0];
        }
        mark(gameCard);
      }
    },
    leave: function() {
      if (gameCard) {
        unmark(gameCard);
      }
    }
  },

  Hosts: {
    view: new ListView(function() {
      var grid = document.getElementById('host-grid');
      if (!grid) {
        return [];
      }
      return Array.from(grid.children).filter(function(el) {
        return isElementVisible(el);
      });
    }),
    up: function() { Navigation.change(Views.TopNav); },
    left: function() { this.view.prev(); },
    right: function() { this.view.next(); },
    accept: function() {
      var el = getEl(this.view.current());
      if (el) {
        el.click();
      }
    },
    back: function() {
      if (api && api.paired && api.online) {
        showApps(api);
        Navigation.resetTo(Views.Apps);
      } else {
        showTerminateMoonlightDialog();
      }
    },
    enter: function() { mark(this.view.current()); },
    leave: function() { unmark(this.view.current()); }
  },

  Settings: {
    view: new ListView(function() {
      var page = document.getElementById('settings-page');
      if (!page) {
        return [];
      }
      return Array.from(page.querySelectorAll('.setting-row, .setting-action-btn')).filter(function(el) {
        return isElementVisible(el);
      });
    }),
    up: function() {
      var items = this.view.getItems();
      if (items.length === 0 || this.view.index === 0) {
        Navigation.change(Views.TopNav);
        return;
      }
      this.view.prev();
    },
    down: function() {
      var items = this.view.getItems();
      if (items.length === 0 || this.view.index >= items.length - 1) {
        return;
      }
      this.view.next();
    },
    left: function() {
      var el = getEl(this.view.current());
      if (!el) {
        return;
      }
      var settingKey = el.getAttribute('data-setting');
      if (settingKey && typeof adjustSetting === 'function') {
        adjustSetting(settingKey, -1);
      } else {
        this.view.prev();
      }
    },
    right: function() {
      var el = getEl(this.view.current());
      if (!el) {
        return;
      }
      var settingKey = el.getAttribute('data-setting');
      if (settingKey && typeof adjustSetting === 'function') {
        adjustSetting(settingKey, 1);
      } else {
        this.view.next();
      }
    },
    accept: function() {
      var el = getEl(this.view.current());
      if (!el) {
        return;
      }
      var settingKey = el.getAttribute('data-setting');
      if (settingKey && typeof adjustSetting === 'function') {
        adjustSetting(settingKey, 1);
      } else {
        el.click();
      }
    },
    back: function() {
      if (typeof closeSettingsPage === 'function') {
        closeSettingsPage();
      }
    },
    enter: function() {
      mark(this.view.current());
    },
    leave: function() {
      unmark(this.view.current());
    }
  },

  CloseAppDialog: {
    view: new ListView(function() {
      return ['cancelQuitApp', 'continueQuitApp'];
    }),
    left: function() { this.view.prev(); },
    right: function() { this.view.next(); },
    up: function() {},
    down: function() {},
    accept: function() {
      var el = getEl(this.view.current());
      if (el) {
        el.click();
      }
    },
    back: function() {
      var cancelBtn = document.getElementById('cancelQuitApp');
      if (cancelBtn) {
        cancelBtn.click();
      }
    },
    enter: function() {
      this.view.setIndex(1);
      mark(this.view.current());
    },
    leave: function() { unmark(this.view.current()); }
  },

  TerminateMoonlightDialog: {
    view: new ListView(function() {
      return ['cancelTerminateMoonlight', 'exitTerminateMoonlight'];
    }),
    left: function() { this.view.prev(); },
    right: function() { this.view.next(); },
    up: function() {},
    down: function() {},
    accept: function() {
      var el = getEl(this.view.current());
      if (el) {
        el.click();
      }
    },
    back: function() {
      var cancelBtn = document.getElementById('cancelTerminateMoonlight');
      if (cancelBtn) {
        cancelBtn.click();
      }
    },
    enter: function() {
      this.view.setIndex(0);
      mark(this.view.current());
    },
    leave: function() { unmark(this.view.current()); }
  },

  DeleteHostDialog: {
    view: new ListView(function() {
      return ['cancelDeleteHost', 'continueDeleteHost'];
    }),
    left: function() { this.view.prev(); },
    right: function() { this.view.next(); },
    up: function() {},
    down: function() {},
    accept: function() {
      var el = getEl(this.view.current());
      if (el) {
        el.click();
      }
    },
    back: function() {
      var cancelBtn = document.getElementById('cancelDeleteHost');
      if (cancelBtn) {
        cancelBtn.click();
      }
    },
    enter: function() {
      this.view.setIndex(0);
      mark(this.view.current());
    },
    leave: function() { unmark(this.view.current()); }
  },

  RestartMoonlightDialog: {
    view: new ListView(function() { return ['pressOK']; }),
    accept: function() { document.getElementById('pressOK').click(); },
    back: function() { document.getElementById('pressOK').click(); },
    enter: function() { mark('pressOK'); },
    leave: function() { unmark('pressOK'); }
  },

  PairingDialog: {
    view: new ListView(function() { return ['cancelPairingDialog']; }),
    accept: function() { document.getElementById('cancelPairingDialog').click(); },
    back: function() { document.getElementById('cancelPairingDialog').click(); },
    enter: function() { mark('cancelPairingDialog'); },
    leave: function() { unmark('cancelPairingDialog'); }
  },

  AddHostDialog: {
    view: new ListView(function() {
      var toggle = document.getElementById('manualInputToggle');
      if (toggle && toggle.checked) {
        return ['manualInputToggle', 'manualIPAddress', 'cancelAddHost', 'continueAddHost'];
      }
      return ['manualInputToggle', 'ipPart1', 'ipPart2', 'ipPart3', 'ipPart4', 'cancelAddHost', 'continueAddHost'];
    }),
    left: function() { this.view.prev(); },
    right: function() { this.view.next(); },
    up: function() {
      var toggle = document.getElementById('manualInputToggle');
      var curr = this.view.current();
      if (curr && curr.indexOf('ipPart') === 0 && (!toggle || !toggle.checked)) {
        adjustIpPartValue.call(this, 1);
      } else {
        this.view.prev();
      }
    },
    down: function() {
      var toggle = document.getElementById('manualInputToggle');
      var curr = this.view.current();
      if (curr && curr.indexOf('ipPart') === 0 && (!toggle || !toggle.checked)) {
        adjustIpPartValue.call(this, -1);
      } else {
        this.view.next();
      }
    },
    accept: function() {
      var el = getEl(this.view.current());
      if (el) {
        el.click();
      }
    },
    selectBtn: function() {
      var toggle = document.getElementById('manualInputToggle');
      if (toggle) {
        toggle.click();
      }
    },
    back: function() {
      var cancelBtn = document.getElementById('cancelAddHost');
      if (cancelBtn) {
        cancelBtn.click();
      }
    },
    enter: function() { mark(this.view.current()); },
    leave: function() { unmark(this.view.current()); }
  }
};

var Navigation = (function() {
  var hasFocus = true;

  var Stack = (function() {
    var viewStack = [];

    function push(view) {
      if (get()) {
        get().leave();
      }
      viewStack.push(view);
      hasFocus = true;
      get().enter();
    }

    function change(view) {
      if (viewStack.length > 0) {
        get().leave();
        viewStack[viewStack.length - 1] = view;
      } else {
        viewStack.push(view);
      }
      hasFocus = true;
      get().enter();
    }

    function resetTo(view) {
      if (get()) {
        get().leave();
      }
      viewStack = [view];
      hasFocus = true;
      get().enter();
    }

    function pop() {
      if (viewStack.length > 1) {
        get().leave();
        viewStack.pop();
        hasFocus = true;
        get().enter();
      }
    }

    function get() {
      return viewStack[viewStack.length - 1];
    }

    return { get: get, push: push, change: change, resetTo: resetTo, pop: pop };
  })();

  var State = (function() {
    var running = false;

    function start() {
      if (!running) {
        running = true;
        window.addEventListener('mousemove', loseFocus);
      }
    }

    function stop() {
      if (running) {
        running = false;
        window.removeEventListener('mousemove', loseFocus);
      }
    }

    function isRunning() {
      return running;
    }

    return { start: start, stop: stop, isRunning: isRunning };
  })();

  function loseFocus() {
    if (hasFocus) {
      hasFocus = false;
      if (Stack.get()) {
        Stack.get().leave();
      }
    }
  }

  function focus() {
    if (!hasFocus) {
      hasFocus = true;
      if (Stack.get()) {
        Stack.get().enter();
      }
    }
  }

  function runOp(name) {
    return function() {
      if (!State.isRunning()) {
        return;
      }
      if (!hasFocus) {
        focus();
        return;
      }
      var view = Stack.get();
      if (view && typeof view[name] === 'function') {
        view[name]();
      }
    };
  }

  return {
    accept: runOp('accept'),
    back: runOp('back'),
    left: runOp('left'),
    right: runOp('right'),
    up: runOp('up'),
    down: runOp('down'),
    startBtn: runOp('startBtn'),
    selectBtn: runOp('selectBtn'),
    push: Stack.push,
    change: Stack.change,
    resetTo: Stack.resetTo,
    pop: Stack.pop,
    start: State.start,
    stop: State.stop
  };
})();
