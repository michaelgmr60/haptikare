const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const choose = (elements, test) => elements.forEach(el => el.setAttribute("aria-pressed", String(test(el))));
const select = selector => document.querySelector(selector);
const all = selector => Array.from(document.querySelectorAll(selector));

if (!reduced.matches) select(".hero-copy").classList.add("intro-in");

const viewpoints = [
  ["Front sensor array", "Three outward-facing pods cover left, center and right. The sensor mount sits above the front closure."],
  ["Side power dock", "The removable battery pack sits on the hip. The USB-C port is accessible from the side."],
  ["Stretch and lining", "The flexible strap follows your waist, and the soft lining sits against your body."],
  ["Padded side panel", "The belt widens over the hip. From here you can see how the outer pod angles toward the edge of the front field."]
];

function mountTurntable({ stage, image, previous, next, automatic, status, guide, autoLabel, pauseLabel }) {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  stage.append(canvas);
  const drawing = canvas.getContext("2d");
  const buttons = Array.from(guide.querySelectorAll("[data-viewpoint]"));
  const heading = guide.querySelector(".view-caption strong");
  const description = guide.querySelector(".view-caption span");
  let frames = [];
  let loaded = [];
  let position = 0;
  let target = 0;
  let visibleFrame = -1;
  let visibleView = -1;
  let request = 0;
  let playing = false;
  let lastTime = 0;
  let pointer = null;

  function wrap(value) {
    return (value % frames.length + frames.length) % frames.length;
  }

  function warm() {
    if (loaded.length) return;
    loaded = frames.map(source => {
      const frame = new Image();
      frame.src = source;
      return frame;
    });
  }

  function paint() {
    if (!frames.length) return;
    const current = wrap(position);
    const index = wrap(Math.round(current));
    const view = Math.round(current / frames.length * viewpoints.length) % viewpoints.length;
    if (index !== visibleFrame) {
      image.src = frames[index];
      visibleFrame = index;
    }
    if (view !== visibleView) {
      [heading.textContent, description.textContent] = viewpoints[view];
      choose(buttons, button => Number(button.dataset.viewpoint) === view);
      visibleView = view;
    }
    const floor = Math.floor(current);
    const fraction = current - floor;
    const first = loaded[floor];
    const second = loaded[wrap(floor + 1)];
    const blend = drawing && !reduced.matches && fraction > .01 && fraction < .99 &&
      first?.complete && first.naturalWidth && second?.complete && second.naturalWidth;
    stage.classList.toggle("interpolating", Boolean(blend));
    if (!blend) return;
    const {naturalWidth: width, naturalHeight: height} = first;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    drawing.clearRect(0, 0, width, height);
    drawing.globalAlpha = 1 - fraction;
    drawing.drawImage(first, 0, 0, width, height);
    drawing.globalCompositeOperation = "lighter";
    drawing.globalAlpha = fraction;
    drawing.drawImage(second, 0, 0, width, height);
    drawing.globalAlpha = 1;
    drawing.globalCompositeOperation = "source-over";
  }

  function advance(now) {
    request = 0;
    const elapsed = now - lastTime;
    if (!playing) {
      const remaining = target - position;
      position = Math.abs(remaining) < .025 ? target : position + remaining * (1 - Math.exp(-elapsed / 48));
    } else if (reduced.matches) {
      if (elapsed < 800) {
        schedule();
        return;
      }
      position = Math.round(position) + 1;
    } else {
      position += Math.min(elapsed, 48) * frames.length / 6000;
    }
    lastTime = now;
    paint();
    if (playing || position !== target) schedule();
  }

  function schedule() {
    if (!request) request = requestAnimationFrame(advance);
  }

  function stop() {
    cancelAnimationFrame(request);
    request = 0;
    playing = false;
    position = target = Math.round(position);
    automatic.setAttribute("aria-pressed", "false");
    automatic.textContent = autoLabel;
    paint();
  }

  function jump(value, announce = true) {
    stop();
    if (!frames.length) return;
    position = target = wrap(value);
    paint();
    if (announce) status.textContent = "Viewing angle " + (position + 1) + " of " + frames.length + ".";
  }

  function move(by) {
    warm();
    jump(Math.round(position) + by);
  }

  previous.addEventListener("click", () => move(-1));
  next.addEventListener("click", () => move(1));
  buttons.forEach((button, index) => button.addEventListener("click", () => {
    warm();
    jump(Math.round(index * frames.length / buttons.length), false);
    status.textContent = viewpoints[index].join(". ");
  }));
  automatic.addEventListener("click", () => {
    if (playing) return stop();
    if (!frames.length) return;
    warm();
    playing = true;
    lastTime = performance.now();
    automatic.setAttribute("aria-pressed", "true");
    automatic.textContent = pauseLabel;
    schedule();
  });
  stage.addEventListener("pointerenter", warm, {once: true});
  stage.addEventListener("focus", warm, {once: true});
  stage.addEventListener("keydown", event => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    move(event.key === "ArrowRight" ? 1 : -1);
  });
  stage.addEventListener("pointerdown", event => {
    if (!frames.length || !event.isPrimary || (event.pointerType === "mouse" && event.button !== 0)) return;
    stop();
    warm();
    pointer = {id: event.pointerId, x: event.clientX, start: position};
    stage.setPointerCapture(event.pointerId);
  });
  stage.addEventListener("pointermove", event => {
    if (pointer?.id !== event.pointerId) return;
    const turnWidth = Math.max(stage.clientWidth * 1.4, 360);
    target = pointer.start - (event.clientX - pointer.x) * frames.length / turnWidth;
    if (reduced.matches) {
      position = Math.round(target);
      paint();
    } else {
      if (!request) lastTime = performance.now();
      schedule();
    }
  });
  ["pointerup", "pointercancel", "lostpointercapture"].forEach(type => {
    stage.addEventListener(type, event => {
      if (pointer?.id !== event.pointerId) return;
      pointer = null;
      target = Math.round(target);
      status.textContent = "Viewing angle " + (wrap(target) + 1) + " of " + frames.length + ".";
    });
  });

  return {
    stop, warm,
    setFrames(sources) {
      frames = sources;
      loaded = [];
      visibleFrame = -1;
      visibleView = -1;
      pointer = null;
      jump(0, false);
    }
  };
}

const heroTurntable = mountTurntable({
  stage: select("#spin-stage"), image: select("#spin-image"), previous: select("#spin-prev"), next: select("#spin-next"),
  automatic: select("#spin-auto"), status: select("#spin-status"), guide: select("#hero-view-guide"),
  autoLabel: "Auto-rotate", pauseLabel: "Pause rotation"
});
heroTurntable.setFrames(window.HAPTIKARE_SPIN || []);

const parts = {
  sensor: ["A sensor inside the buckle.", "The forward module lifts away from its seat. The mount keeps it centered so the sensor points straight ahead when installed."],
  left: ["The left-facing sensor.", "The left module sits on an angled mount that points it outward. Separate the module to see how it seats behind the exterior panel."],
  right: ["The right-facing sensor.", "The right module angles outward beside the power bank. Its mount sets the direction when the module is reattached."],
  padding: ["A soft panel against the waist.", "The shaped front padding distributes contact across the waist. Stretch fabric wraps toward the back, where it can flex."],
  clasp: ["A front closure you can locate by touch.", "A raised release paddle marks where the clasp opens. Magnets help align the parts, and a separate hook engages the latch."],
  power: ["A removable side power bank.", "The pack powers the sensors and vibration motors when docked. Magnets guide it into position, and a hook secures it. Release the hook to slide the pack out for USB-C charging."]
};
const partButtons = all("[data-part]");
const partPicture = select("#anatomy-picture");
const partHotspots = select("#part-hotspots");
const closePartButton = select("#close-part");
const partPanel = select("#part-panel");
const partName = select("#part-name");
const partDescription = select("#part-description");
const inspectButton = select("#inspect-module");
const powerLink = select("#part-power-link");
const assembly = select("#assembly");
const assemblyImage = select("#assembly-view");
const assemblyState = select("#assembly-state");
const attachButton = select("#assembly-toggle");
const backButton = select("#assembly-back");
const waistMotion = window.HAPTIKARE_MOTIONS?.waist || [];
const inspection = {
  ...window.HAPTIKARE_INSPECT,
  power: [...(window.HAPTIKARE_MOTIONS?.power || [])].reverse(),
  padding: [...waistMotion.slice(8), ...waistMotion.slice(0, 16).reverse(), ...waistMotion.slice(1, 9)]
};
const sensorPlayback = {
  opening: "Separating sensor", open: "Mount exposed", closing: "Reseating sensor", closed: "Sensor seated",
  openAction: "Separate module", closeAction: "Reattach module"
};
const partPlayback = {
  sensor: { ...sensorPlayback, alt: "The forward sensor lifts out of its recessed buckle mount." },
  left: { ...sensorPlayback, alt: "The left sensor lifts out of its angled mount." },
  right: { ...sensorPlayback, alt: "The right sensor lifts out of its angled mount beside the power bank." },
  clasp: {
    opening: "Releasing clasp", open: "Hook released", closing: "Engaging clasp", closed: "Clasp engaged",
    openAction: "Release clasp", closeAction: "Close clasp", alt: "The tactile release moves out of the front clasp and exposes its retention hook."
  },
  power: {
    opening: "Removing power bank", open: "Power bank separated", closing: "Sliding into the dock", closed: "Power bank docked",
    openAction: "Remove power bank", closeAction: "Reattach module", alt: "The power bank lifts from the side dock with its USB-C port visible."
  },
  padding: {
    opening: "Turning around the waist", open: "Front fit",
    alt: "Front and angled waist views show how the padded sections curve around the body."
  }
};
const preparedMotions = new Map();
let moduleAngle = 0;
let separated = false;
let moduleTimer = null;
let playbackRevision = 0;
let activeArrow = null;

function stopPartAnimation() {
  clearTimeout(moduleTimer);
  playbackRevision++;
}

function prepareMotion(frames) {
  if (!preparedMotions.has(frames)) {
    const ready = Promise.all([...new Set(frames)].map(source => {
      const frame = new Image();
      frame.src = source;
      return frame.decode();
    })).catch(error => {
      preparedMotions.delete(frames);
      throw error;
    });
    preparedMotions.set(frames, ready);
  }
  return preparedMotions.get(frames);
}

function playPartAnimation({ reverse = false, replay = false, zoomFirst = false } = {}) {
  stopPartAnimation();
  const revision = playbackRevision;
  const part = activeArrow.dataset.part;
  const frames = inspection[part];
  const captions = partPlayback[part];
  if (!frames?.length) {
    assemblyState.textContent = "Animation unavailable.";
    return;
  }
  const startTime = performance.now() + (zoomFirst && !reduced.matches ? 500 : 0);
  assemblyState.textContent = "Preparing animation";
  const showFrame = index => {
    moduleAngle = index;
    assemblyImage.src = frames[index];
  };
  prepareMotion(frames).then(() => {
    if (revision !== playbackRevision) return;
    moduleTimer = setTimeout(start, Math.max(0, startTime - performance.now()));
  }, () => {
    if (revision === playbackRevision) assemblyState.textContent = "Animation could not load. Try replaying it.";
  });

  function start() {
    if (replay || zoomFirst) showFrame(0);
    assembly.dataset.animationPart = part;
    assemblyImage.alt = captions.alt;
    assembly.setAttribute("aria-hidden", "false");
    separated = !reverse;
    attachButton.hidden = !captions.openAction;
    if (captions.openAction) attachButton.textContent = reverse ? captions.openAction : captions.closeAction;
    backButton.hidden = false;
    const target = reverse ? 0 : frames.length - 1;
    const finish = reverse ? captions.closed : captions.open;
    if (reduced.matches || target === moduleAngle) {
      showFrame(target);
      assemblyState.textContent = finish;
      return;
    }
    assemblyState.textContent = reverse ? captions.closing : captions.opening;
    const step = target > moduleAngle ? 1 : -1;
    const interval = part === "padding" ? 76 : 112;
    function advance() {
      showFrame(moduleAngle + step);
      if (moduleAngle === target) assemblyState.textContent = finish;
      else moduleTimer = setTimeout(advance, interval);
    }
    moduleTimer = setTimeout(advance, interval);
  }
}

function hidePartAnimation() {
  stopPartAnimation();
  assembly.setAttribute("aria-hidden", "true");
  attachButton.hidden = true;
  backButton.hidden = true;
  assemblyState.textContent = "Zoomed view";
}

function showPart(button) {
  const id = button.dataset.part;
  const [x, y] = button.dataset.zoomAt.split(" ").map(Number);
  const scale = 2;
  // Limit the pan so the render still fills the frame at its edges.
  const offset = coordinate => Math.min(0, Math.max(100 - scale * 100, 50 - scale * coordinate));
  partPicture.style.setProperty("--zoom-x", offset(x) + "%");
  partPicture.style.setProperty("--zoom-y", offset(y) + "%");
  partPicture.style.setProperty("--zoom-scale", scale);
  activeArrow = button;
  button.setAttribute("aria-expanded", "true");
  partHotspots.hidden = true;
  closePartButton.hidden = false;
  [partName.textContent, partDescription.textContent] = parts[id];
  powerLink.hidden = id !== "power";
  partPanel.hidden = false;
  closePartButton.focus();
  playPartAnimation({zoomFirst: true});
}
function closePart() {
  if (!activeArrow) return;
  hidePartAnimation();
  partPicture.style.removeProperty("--zoom-x");
  partPicture.style.removeProperty("--zoom-y");
  partPicture.style.removeProperty("--zoom-scale");
  closePartButton.hidden = true;
  partPanel.hidden = true;
  partHotspots.hidden = false;
  activeArrow.setAttribute("aria-expanded", "false");
  activeArrow.focus();
  activeArrow = null;
}
partButtons.forEach(button => button.addEventListener("click", () => showPart(button)));
closePartButton.addEventListener("click", closePart);
partPanel.closest(".tour").addEventListener("keydown", event => {
  if (event.key !== "Escape" || !activeArrow) return;
  event.preventDefault();
  closePart();
});
inspectButton.addEventListener("click", () => playPartAnimation({replay: true}));
attachButton.addEventListener("click", () => playPartAnimation({reverse: separated}));
backButton.addEventListener("click", () => {
  hidePartAnimation();
  inspectButton.focus({preventScroll:true});
});

const order = select("#order-quantity");
const currency = new Intl.NumberFormat("en-PH", {style:"currency", currency:"PHP", minimumFractionDigits:0, maximumFractionDigits:0});
const unitPrice = 1599;
const minusOrder = select("#order-less");
const plusOrder = select("#order-more");
function updateOrder(value, commit) {
  const quantity = Math.min(20, Math.max(1, Math.trunc(Number(value)) || 1));
  if (commit) order.value = quantity;
  const total = currency.format(unitPrice * quantity);
  select("#price-line").textContent = quantity + " × HaptiKare Comfort";
  select("#price-subtotal").textContent = total;
  select("#price-total").value = total;
  minusOrder.disabled = quantity <= 1;
  plusOrder.disabled = quantity >= 20;
  return quantity;
}
minusOrder.addEventListener("click",() => updateOrder(Number(order.value)-1,true));
plusOrder.addEventListener("click",() => updateOrder(Number(order.value)+1,true));
order.addEventListener("input",() => updateOrder(order.value,false));
order.addEventListener("change",() => updateOrder(order.value,true));

const buy = select("#buy-belt");
const buyDialog = select("#buy-dialog");
const copyBox = select("#buy-copy-text");
const buyFeedback = select("#buy-feedback");
buy.addEventListener("click", () => {
  const quantity = updateOrder(order.value,true);
  const count = quantity + " " + (quantity === 1 ? "belt" : "belts");
  const total = currency.format(unitPrice * quantity);
  select("#buy-quantity").textContent = count;
  select("#buy-total").value = total;
  copyBox.value = [
    "HaptiKare Comfort · Lagoon",
    "Quantity: " + count,
    "Unit price: " + currency.format(unitPrice),
    "Product total: " + total,
    "Includes one removable USB-C power bank per belt.",
    "Availability and delivery to be confirmed."
  ].join("\n");
  copyBox.hidden = true;
  buyFeedback.textContent = "";
  buyDialog.showModal();
});
buyDialog.addEventListener("close", () => buy.focus({preventScroll:true}));
select("#buy-copy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(copyBox.value);
    buyFeedback.textContent = "Order details copied.";
  } catch {
    copyBox.hidden = false;
    copyBox.focus();
    copyBox.select();
    buyFeedback.textContent = "The order details are selected. Use your device’s Copy command.";
  }
});

const field = select("#field");
const context = field.getContext("2d");
const directionButtons = all("[data-direction]");
const distance = select("#distance");
const distanceValue = select("#distance-value");
const demoPlay = select("#play-demo");
const region = select("#cue");
const cueMeter = select("#cue-meter");
const cueLevel = select("#cue-level");
const batteryMeter = select("#battery-meter");
const batteryLevel = select("#battery-level");
const batteryTest = select("#battery-test");
const fieldMode = select("#field-mode");
const unpin = select("#release-obstacle");
const cueExamples = all("[data-cue-example]");
const cueGuideResult = select("#cue-guide-result");
const sensorReadouts = all("[data-sensor-readout]").map(card => ({
  card, key: card.dataset.sensorReadout, state: card.querySelector("strong"), reading: card.querySelector("small")
}));
const places = { left: -2.05, front: -Math.PI / 2, right: -1.09 };
const sectors = { left: [-2.54,-1.82], front: [-1.82,-1.32], right: [-1.32,-.60] };
const label = { left: "Left", front: "Front", right: "Right" };
const fieldRadius = 239;
const closestRadius = 48;
const minMetres = Number(distance.min);
const metresLimit = Number(distance.max);
const nearLimit = .8;
const mediumLimit = 2;
const cuePatterns = {
  rapid: { label: "Rapid pulse", strength: 100, waves: 3, color: "255,199,126" },
  "semi-rapid": { label: "Semi-rapid pulse", strength: 70, waves: 2, color: "204,190,255" },
  gentle: { label: "Gentle pulse", strength: 45, waves: 1, color: "120,244,205" },
  clear: { label: "No vibration", strength: 0, waves: 0 }
};
const inactiveSensorLabels = { off: "Power off", standby: "Standby", out: "Beyond alert range" };
let direction = "front";
let range = Number(distance.value);
let battery = 85;
let demoTimer = null;
let animation = 0;
let pulseProgress = 1;
let pointerObstacle = null;
let hoverPreset = null;
let fieldActivity = "manual";

function vibrationPattern(position, metres) {
  if (!battery || position === "clear" || metres > metresLimit) return "clear";
  if (metres < nearLimit) return "rapid";
  return metres < mediumLimit ? "semi-rapid" : "gentle";
}

function setFieldActivity(mode) {
  if (fieldActivity === mode) return;
  fieldActivity = mode;
  fieldMode.dataset.mode = mode;
  fieldMode.textContent = mode === "pinned" ? "Obstacle pinned" : mode === "tracking" ? "Following pointer" : "Simulated view";
  unpin.hidden = mode !== "pinned";
}

function updateSensors(pattern, value) {
  for (const {card,key,state,reading} of sensorReadouts) {
    const targeted = key === direction;
    const level = battery === 0 ? "off" : !targeted ? "standby" : pattern === "clear" ? "out" : pattern;
    const detail = battery === 0 ? "Battery empty" : targeted ? value + " m" : "No target";
    const description = inactiveSensorLabels[level] ?? cuePatterns[level].label;
    if (card.dataset.level !== level) card.dataset.level = level;
    if (state.textContent !== description) state.textContent = description;
    if (reading.textContent !== detail) reading.textContent = detail;
  }
}

function textAt(value, x, y, tint, size = 17, weight = 640) {
  context.font = weight + " " + size + "px Segoe UI, sans-serif";
  context.textAlign = "center"; context.textBaseline = "middle"; context.fillStyle = tint;
  context.fillText(value, x, y);
}
function arc(x, y, radius, from, to, color, width) {
  context.beginPath(); context.arc(x, y, radius, from, to);
  context.strokeStyle = color; context.lineWidth = width;
  context.stroke();
}
function xy(radius, theta) { return [350 + radius * Math.cos(theta), 322 + radius * Math.sin(theta)]; }
function radiusForMetres(metres) {
  return closestRadius + (metres - minMetres) / (metresLimit - minMetres) * (fieldRadius - closestRadius);
}
function metresForRadius(radius) {
  const metres = minMetres + (radius - closestRadius) / (fieldRadius - closestRadius) * (metresLimit - minMetres);
  return Math.round(metres / Number(distance.step)) * Number(distance.step);
}
function draw(progress = 1) {
  if (!context) return;
  pulseProgress = progress;
  const fill = context.createLinearGradient(0, 0, 0, 492);
  fill.addColorStop(0, "#122b42"); fill.addColorStop(1, "#102135");
  context.fillStyle = fill; context.fillRect(0, 0, 700, 492);
  context.lineWidth = 1; context.strokeStyle = "#83bcc421"; context.beginPath();
  for (let x = 14; x < 700; x += 30) { context.moveTo(x, 0); context.lineTo(x, 492); }
  for (let y = 12; y < 492; y += 30) { context.moveTo(0, y); context.lineTo(700, y); }
  context.stroke();
  const {strength, waves, color} = cuePatterns[vibrationPattern(direction, range)];
  const pulseFrame = progress >= 1 ? 1 : (progress * waves) % 1;
  Object.entries(sectors).forEach(([key, angles]) => {
    const enabled = key === direction && strength > 0;
    context.beginPath(); context.moveTo(350, 322); context.arc(350, 322, fieldRadius, angles[0], angles[1]); context.closePath();
    context.fillStyle = enabled ? "#63edbd26" : "#9dbce309"; context.fill();
    arc(350, 322, fieldRadius, angles[0], angles[1], enabled ? "#6fd6b685" : "#749ab221", 1.5);
    [nearLimit, mediumLimit].forEach(t => arc(350, 322, radiusForMetres(t), angles[0], angles[1], enabled ? "#83d9c46b" : "#84a9be4a", 1.4));
    const [x, y] = xy(264, places[key]);
    textAt(label[key], x, y, enabled ? "#c8ffe9" : "#aecbdc", 19);
  });
  [nearLimit, mediumLimit, metresLimit].forEach(metres => {
    const [x,y] = xy(radiusForMetres(metres),-2.45);
    textAt(metres+" m",x-24,y-4,"#8fc3cb",15,550);
  });
  context.beginPath(); context.ellipse(350, 341, 75, 45, 0, 0, Math.PI * 2);
  context.fillStyle = "#254352"; context.fill();
  context.lineWidth = 11; context.strokeStyle = "#3d6a77"; context.stroke();
  context.lineWidth = 1.2; context.strokeStyle = "#a8c9ce"; context.stroke();
  Object.entries(places).forEach(([key, theta]) => {
    const highlight = key === direction && strength > 0;
    const x = 350 + Math.cos(theta) * 120;
    const y = 344 + Math.sin(theta) * 48;
    if (highlight && progress < .99) arc(x,y,11 + 15 * pulseFrame,0,Math.PI * 2,
      "rgba("+color+","+(.72*(1-pulseFrame))+")",3);
    context.beginPath(); context.roundRect(x-11,y-7,22,14,4);
    context.fillStyle = highlight ? "rgb("+color+")" : "#a2c8ce"; context.fill();
    context.strokeStyle = "#173749"; context.lineWidth = 2; context.stroke();
    textAt(key === "front" ? "C" : key[0].toUpperCase(), x, y, "#183347", 10, 750);
  });
  textAt("BELT",350,348,"#c1d8e0",15,750);
  textAt("Overhead illustration",350,435,"#a6c5d5",17,550);
  if (direction !== "clear" || pointerObstacle) {
    const a = pointerObstacle?.angle ?? places[direction];
    const radius = pointerObstacle?.radius ?? radiusForMetres(range);
    const [x,y] = pointerObstacle ? [pointerObstacle.x, pointerObstacle.y] : xy(radius,a);
    if (strength > 0 && progress < 1) {
      const wave = 18 + pulseFrame * Math.max(0,radius - 18);
      arc(350, 322, wave, a-.16, a+.16, "rgba(" + color + "," +
        (.92 * (1-pulseFrame * .8)) + ")", 4);
    }
    if (fieldActivity === "pinned") {
      context.save();
      context.setLineDash([4,6]);
      context.strokeStyle = "#f7ca8c87"; context.lineWidth = 1.4;
      context.beginPath(); context.moveTo(350,322); context.lineTo(x,y); context.stroke();
      context.restore();
      arc(x,y,20,0,Math.PI * 2,"#ffcb84bc",2.2);
    } else if (pointerObstacle) arc(x,y,15,0,Math.PI * 2,"#ffcb8485",1.6);
    context.save(); context.translate(x,y); context.rotate(Math.PI / 4);
    context.fillStyle = "#ffd08c"; context.shadowBlur = 19; context.shadowColor = "#ffc7789c"; context.fillRect(-8,-8,16,16);
    context.restore();
  }
}

function pulse() {
  cancelAnimationFrame(animation);
  if (reduced.matches || vibrationPattern(direction, range) === "clear") return draw();
  const started = performance.now();
  const step = now => {
    const fraction = Math.min(1, (now - started) / 850);
    draw(fraction);
    if (fraction < 1) animation = requestAnimationFrame(step);
  };
  animation = requestAnimationFrame(step);
}
function setCue(next, nextRange, animate = true) {
  direction = next;
  range = Math.max(minMetres, Math.min(metresLimit, nextRange));
  const numeric = range.toFixed(2);
  distance.value = String(range);
  distance.disabled = direction === "clear";
  distance.setAttribute("aria-valuetext", numeric + " meters");
  distanceValue.textContent = direction === "clear" ? (pointerObstacle ? "Outside sensor field" : "No obstacle") : numeric + " m";
  choose(directionButtons, el => el.dataset.direction === direction);
  const pattern = vibrationPattern(direction, range);
  const {strength, label: cueLabel} = cuePatterns[pattern];
  cueMeter.value = strength;
  choose(cueExamples, button => button.dataset.cueExample === pattern);
  cueLevel.textContent = cueLabel;
  cueMeter.setAttribute("aria-valuetext", cueLabel);
  region.parentElement.dataset.pattern = pattern;
  updateSensors(pattern,numeric);
  let message;
  if (battery === 0) message = "Battery empty. The belt cannot provide an obstacle cue.";
  else if (direction === "clear") message = pointerObstacle ?
    "The obstacle is outside the illustrated sensor field. No vibration cue is shown." :
    "No obstacle is selected. This example sends no vibration cue.";
  else if (!strength) message = "The obstacle is beyond the illustrated "+metresLimit.toFixed(2)+" m alert distance. No vibration cue is shown.";
  else {
    const where = direction === "front" ? "ahead" : ("on the " + direction);
    const channel = direction === "front" ? "center" : direction;
    message = "An obstacle " + where + " triggers a " + pattern + " " + channel + " vibration cue.";
  }
  if (region.textContent !== message) region.textContent = message;
  const guideResult = battery && strength ? numeric + " m · " + message : message;
  if (cueGuideResult.textContent !== guideResult) cueGuideResult.textContent = guideResult;
  animate ? pulse() : draw(pulseProgress);
}
function clearPointer() {
  pointerObstacle = null;
  hoverPreset = null;
  setFieldActivity("manual");
}
function placePointer(event) {
  const bounds = field.getBoundingClientRect();
  const x = (event.clientX - bounds.left) * field.width / bounds.width;
  const y = (event.clientY - bounds.top) * field.height / bounds.height;
  const angle = Math.atan2(y - 322, x - 350);
  const radius = Math.hypot(y - 322, x - 350);
  const position = radius >= closestRadius && radius <= fieldRadius ?
    Object.keys(sectors).find(name => angle >= sectors[name][0] && angle <= sectors[name][1]) || "clear" : "clear";
  const newRange = Math.max(minMetres,Math.min(metresLimit,metresForRadius(radius)));
  const first = !pointerObstacle;
  pointerObstacle = {x,y,angle,radius};
  if (first || position !== direction || (position !== "clear" && newRange !== range)) {
    const changedPattern = vibrationPattern(position, newRange) !== vibrationPattern(direction, range);
    setCue(position, newRange, first || position !== direction || changedPattern);
  }
  else draw(pulseProgress);
}
function stopDemo() {
  if (demoTimer !== null) clearInterval(demoTimer);
  demoTimer = null;
  demoPlay.textContent = "Play example";
  demoPlay.setAttribute("aria-pressed","false");
}
directionButtons.forEach(button => button.addEventListener("click", () => {
  stopDemo(); clearPointer(); setCue(button.dataset.direction, range);
}));
field.addEventListener("pointermove", event => {
  if (event.pointerType === "touch" || fieldActivity === "pinned") return;
  if (!hoverPreset) { hoverPreset = {direction,range}; stopDemo(); }
  setFieldActivity("tracking");
  placePointer(event);
});
field.addEventListener("pointerleave", event => {
  if (event.pointerType === "touch" || fieldActivity === "pinned" || !hoverPreset) return;
  const preset = hoverPreset;
  clearPointer(); setCue(preset.direction,preset.range,false);
});
field.addEventListener("click", event => {
  stopDemo();
  if (!hoverPreset) hoverPreset = {direction,range};
  setFieldActivity("pinned");
  placePointer(event);
  pulse();
});
unpin.addEventListener("click", () => {
  const preset = hoverPreset || {direction:"front",range:1.1};
  clearPointer(); setCue(preset.direction,preset.range,false);
  const restoreButton=directionButtons.find(button => button.dataset.direction===preset.direction);
  restoreButton?.focus({preventScroll:true});
});
distance.addEventListener("input", () => {
  stopDemo();
  const metres=Number(distance.value);
  if (fieldActivity === "pinned" && pointerObstacle && direction !== "clear") {
    const radius=radiusForMetres(metres);
    const [x,y]=xy(radius,pointerObstacle.angle);
    pointerObstacle={...pointerObstacle,x,y,radius};
  } else clearPointer();
  setCue(direction,metres);
});
demoPlay.addEventListener("click", () => {
  if (demoTimer !== null) return stopDemo();
  clearPointer();
  const sequence = [["front",.55],["front",1.35],["front",5],["clear",1.10]];
  let i = 0;
  demoPlay.setAttribute("aria-pressed","true"); demoPlay.textContent = "Pause example";
  setCue(...sequence[i]);
  demoTimer = setInterval(() => {
    if (++i >= sequence.length) return stopDemo();
    setCue(...sequence[i]);
  }, 1600);
});
batteryTest.addEventListener("click", () => {
  stopDemo();
  battery = battery === 85 ? 18 : battery === 18 ? 0 : 85;
  batteryMeter.value = battery;
  batteryMeter.setAttribute("aria-valuetext", battery + "% simulated battery");
  batteryLevel.textContent = battery === 18 ? "18% · Low battery" : battery === 0 ? "0% · Empty" : "85%";
  batteryTest.textContent = battery === 85 ? "Test low battery" : battery === 18 ? "Test empty battery" : "Restore battery";
  setCue(direction, range);
});
const exampleCues = {
  rapid: ["front", .55],
  "semi-rapid": ["front", 1.35],
  gentle: ["right", 2.5],
  clear: ["clear", 1.1]
};
cueExamples.forEach(button => button.addEventListener("click", () => {
  stopDemo();
  clearPointer();
  setCue(...exampleCues[button.dataset.cueExample]);
}));
setCue(direction, range, false);

const variants = window.HAPTIKARE_VARIANTS || [];
const swatches = select("#swatches");
const spotlight = select("#featured");
const variantImage = select("#variant-image");
const variantName = select("#variant-name");
const variantDescription = select("#variant-description");
const variantDetails = select("#variant-details");
const swatchButtons = [];
const designRotations = window.HAPTIKARE_DESIGN_ROTATIONS || [];
const designViewer = select("#design-turntable");
const designGalleryMode = select("#design-gallery-mode");
const designSpinMode = select("#design-spin-mode");
const designImage = select("#design-spin-image");
let designIndex = 0;
const designTurntable = mountTurntable({
  stage: select("#design-stage"), image: designImage, previous: select("#design-prev"), next: select("#design-next"),
  automatic: select("#design-auto"), status: select("#design-angle-status"), guide: select("#design-view-guide"),
  autoLabel: "Auto-rotate design", pauseLabel: "Pause design rotation"
});
designTurntable.setFrames(designRotations[0] || []);

function designMode(rotateView) {
  designTurntable.stop();
  designViewer.hidden = !rotateView;
  variantImage.hidden = rotateView;
  designGalleryMode.setAttribute("aria-pressed", String(!rotateView));
  designSpinMode.setAttribute("aria-pressed", String(rotateView));
  if (rotateView) {
    designImage.alt = variants[designIndex].name + " belt shown from a rotating viewpoint.";
    designTurntable.warm();
  }
}
designGalleryMode.addEventListener("click",() => designMode(false));
designSpinMode.addEventListener("click",() => designMode(true));

function showVariant(index) {
  const variant = variants[index];
  if (!variant) return;
  variantImage.src = variant.image;
  variantImage.alt = variant.name + " HaptiKare belt with " + variant.material.toLowerCase() + " and a " + variant.buckle.toLowerCase() + ".";
  variantName.textContent = variant.name;
  variantDescription.textContent = variant.material + " · " + variant.buckle;
  variantDetails.textContent = variant.description || variant.treatment + " finish on the padded waist belt.";
  choose(swatchButtons, button => Number(button.dataset.index) === index);
  designIndex = index;
  designTurntable.setFrames(designRotations[index] || []);
  if (!designViewer.hidden) designMode(true);
  if (!reduced.matches) {
    variantImage.classList.remove("asset-in"); requestAnimationFrame(() => variantImage.classList.add("asset-in"));
  }
}
variants.forEach((variant, index) => {
  const button = document.createElement("button");
  button.type = "button"; button.dataset.index = index;
  button.setAttribute("aria-pressed", String(index === 0));
  const dot = document.createElement("span");
  dot.className = "swatch-dot"; dot.setAttribute("aria-hidden", "true"); dot.style.setProperty("--swatch", variant.color);
  button.append(dot, document.createTextNode(variant.name));
  button.addEventListener("click", () => showVariant(index));
  swatchButtons.push(button); swatches.append(button);
  if (!variant.featured) return;
  const card = document.createElement("button");
  card.type = "button"; card.setAttribute("aria-label", "Inspect " + variant.name + " design");
  const visual = document.createElement("img"); visual.src = variant.image; visual.alt = ""; visual.loading = "lazy";
  const title = document.createElement("strong"); title.textContent = variant.name;
  const subtitle = document.createElement("span"); subtitle.textContent = variant.buckle;
  card.append(visual, title, subtitle);
  card.addEventListener("click", () => {
    showVariant(index);
    button.focus({ preventScroll: true });
    button.scrollIntoView({ block: "center", behavior: reduced.matches ? "instant" : "smooth" });
  });
  spotlight.append(card);
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden) { heroTurntable.stop(); stopDemo(); designTurntable.stop(); }
});

// Frames are rendered from Blender. Each sequence plays once and can be paused or scrubbed with the view buttons.
const motionFrames = window.HAPTIKARE_MOTIONS || {};
all("[data-motion]").forEach(block => {
  const name = block.dataset.motion;
  const frames = motionFrames[name] || [];
  const waist = name === "waist";
  const image = block.querySelector("img");
  const status = block.querySelector(".motion-top span");
  const play = block.querySelector(".motion-play");
  const buttons = Array.from(block.querySelectorAll("[data-motion-frame]"));
  const defaultLabel = waist ? "Play fit view" : "Play attachment";
  let frame = waist ? 8 : 0;
  let sequence = [];
  let cursor = 0;
  let interval = null;
  let warmed = false;
  let viewed = false;

  function preload() {
    if (warmed) return;
    warmed = true;
    frames.forEach(src => { const entry = new Image(); entry.src = src; });
  }
  function show(index) {
    if (!frames[index]) return;
    frame = index;
    image.src = frames[index];
    status.textContent = waist ? (index < 6 ? "Left angle" : index > 10 ? "Right angle" : "Front view") :
      (index === 0 ? "Separated" : index === frames.length - 1 ? "Docked" : "Aligning with dock");
    choose(buttons, button => Number(button.dataset.motionFrame) === frame);
  }
  function stop() {
    if (interval !== null) clearInterval(interval);
    interval = null;
    play.textContent = defaultLabel;
    play.setAttribute("aria-pressed", "false");
  }
  function start() {
    if (!frames.length) return;
    preload();
    const last = frames.length - 1;
    const indices = (from, to) => Array.from({length: Math.abs(from-to) + 1}, (_, i) => from + i * (to < from ? -1 : 1));
    sequence = waist
      ? [...indices(8, last), ...indices(last - 1, 0), ...indices(1, 8)]
      : indices(0, last);
    cursor = 0;
    play.textContent = waist ? "Pause fit view" : "Pause attachment";
    play.setAttribute("aria-pressed", "true");
    show(sequence[cursor]);
    interval = setInterval(() => {
      cursor += 1;
      if (cursor >= sequence.length) { stop(); return; }
      show(sequence[cursor]);
    }, reduced.matches ? 220 : waist ? 91 : 109);
  }
  play.addEventListener("click", () => {
    viewed = true;
    if (interval !== null) stop();
    else start();
  });
  buttons.forEach(button => button.addEventListener("click", () => {
    viewed = true;
    stop(); preload(); show(Number(button.dataset.motionFrame));
  }));
  if (waist && !reduced.matches && "IntersectionObserver" in window) {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting && !viewed && !document.hidden) { viewed = true; start(); observer.disconnect(); }
      });
    }, {threshold: .64});
    observer.observe(block);
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
});
