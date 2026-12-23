import './inspector.css';
import { Euler } from 'three';
import { Rosbridge } from '../ros/bridge.ts';
import type { Direction } from '../ros/bridge.ts';
import { listenQos, qosProblem } from '../ros/graph.ts';
import type { Parameter, Qos, Ros, RosNode, ServiceServer, Subscription, Topic } from '../ros/graph.ts';
import { serviceShape } from '../ros/messages.ts';
import type { MessageType } from '../ros/messages.ts';
import { TfBuffer } from '../ros/tf.ts';
import { h } from './dom.ts';
import type { Mounted } from './dom.ts';

const REFRESH_MS = 100;

/** One tab. `refresh` runs ten times a second; the whole view is built again when the graph changes. */
interface View { el: HTMLElement; refresh?(): void; dispose?(): void }
interface Panel { ros: Ros; node: RosNode; show(tab: Tab): void }

const TABS = { graph: 'Graph', topics: 'Topics', calls: 'Calls', parameters: 'Parameters', frames: 'Frames', bridge: 'Bridge' };
type Tab = keyof typeof TABS;
const VIEWS: Record<Tab, (panel: Panel) => View> = {
  graph: graphView, topics: topicsView, calls: callsView, parameters: parametersView, frames: framesView, bridge: bridgeView,
};

/** Kept while the page is open, so a restarted challenge shows the same place in the panel. */
const kept = { tab: 'graph' as Tab, topic: '', node: '', url: 'ws://localhost:9090' };
let bridge: Rosbridge | undefined;

/** Shows what happens inside a ROS graph. Costs nothing while it is closed. */
export function mountInspector(host: HTMLElement, ros: Ros): Mounted {
  const node = ros.node('_inspector');
  bridge?.attach(ros);
  let view: View | undefined, built = '';
  const version = () => `${kept.tab} ${ros.version} ${bridge?.version ?? 0}`;

  const show = (tab: Tab) => {
    if (tab !== kept.tab) body.scrollTop = 0;
    kept.tab = tab;
    build();
  };
  const panel: Panel = { ros, node, show };
  const names = Object.keys(TABS) as Tab[];
  const tabs = names.map((tab) => h('button', {
    type: 'button', role: 'tab', id: `ros-tab-${tab}`, 'aria-controls': 'ros-view', onclick: () => show(tab),
  }, TABS[tab]));
  const body = h('div', { class: 'ros-view', role: 'tabpanel', id: 'ros-view' });
  const bar = h('div', {
    class: 'ros-tabs', role: 'tablist', 'aria-label': 'Parts of the graph',
    onkeydown: (e: KeyboardEvent) => {
      const at = names.indexOf(kept.tab), last = names.length - 1;
      const to = e.key === 'ArrowRight' ? (at + 1) % names.length : e.key === 'ArrowLeft' ? (at + last) % names.length
        : e.key === 'Home' ? 0 : e.key === 'End' ? last : -1;
      if (to < 0) return;
      e.preventDefault();
      e.stopPropagation();
      show(names[to]);
      tabs[to].focus();
    },
  }, ...tabs);
  const root = h('section', { class: 'ros', 'aria-label': 'ROS 2 graph' },
    h('h2', {}, 'ROS 2 graph'),
    h('p', { class: 'ros-note' }, 'ROS 2 is what many robots run on: small programs that send each other messages. This copy runs inside this page, with the real names, messages and rules. It is not a ROS 2 install.'),
    bar, body);

  function build(): void {
    const focused = body.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.key : undefined;
    view?.dispose?.();
    view = VIEWS[kept.tab](panel);
    built = version();
    names.forEach((tab, i) => {
      tabs[i].setAttribute('aria-selected', String(tab === kept.tab));
      tabs[i].tabIndex = tab === kept.tab ? 0 : -1;
    });
    body.setAttribute('aria-labelledby', `ros-tab-${kept.tab}`);
    body.replaceChildren(view.el);
    view.refresh?.();
    if (focused) body.querySelector<HTMLElement>(`[data-key="${CSS.escape(focused)}"]`)?.focus();
  }
  host.append(root);
  build();
  tabs[names.indexOf(kept.tab)].scrollIntoView({ block: 'nearest', inline: 'center' });

  const interval = setInterval(() => {
    if (document.hidden) return;
    if (built !== version()) build();
    else view?.refresh?.();
  }, REFRESH_MS);

  return {
    dispose() {
      clearInterval(interval);
      view?.dispose?.();
      node.destroy();
      root.remove();
    },
  };
}

// Shared pieces

const visible = (endpoint: { node: RosNode }) => !endpoint.node.hidden;
const shownTopics = ({ topics }: Ros): Topic[] => [...topics.values()]
  .filter((t) => t.publishers.some(visible) || t.subscriptions.some(visible))
  .sort((a, b) => a.name.localeCompare(b.name));
const shownNodes = ({ nodes }: Ros): RosNode[] => [...nodes.values()].filter((n) => !n.hidden);

function setText(el: Element, text: string): void { if (el.textContent !== text) el.textContent = text; }
const empty = (text: string) => h('p', { class: 'ros-empty' }, text);
const mono = (text: string) => h('code', {}, text);

/** Publisher and subscription pairs on a topic that never connect, in words. */
function mismatches(topic: Topic): string[] {
  const found = new Set<string>();
  for (const p of topic.publishers.filter(visible)) {
    for (const s of topic.subscriptions.filter(visible)) {
      const problem = qosProblem(p.qos, s.qos);
      if (problem) found.add(`${s.node.name} hears nothing from ${p.node.name}: ${problem}.`);
    }
  }
  return [...found];
}

const number = (n: number) => Number.isInteger(n) ? String(n) : Number.isFinite(n) ? n.toFixed(3) : Number.isNaN(n) ? '.nan' : n < 0 ? '-.inf' : '.inf';

/** Like `ros2 topic echo`, with long lists cut short. */
function yaml(value: unknown, indent = ''): string {
  if (typeof value === 'number') return number(value);
  if (typeof value === 'string') return value === '' ? "''" : value;
  if (typeof value !== 'object' || value === null) return String(value);
  if (ArrayBuffer.isView(value) || Array.isArray(value)) {
    const list = value as ArrayLike<unknown>, n = list.length;
    if (n === 0) return '[]';
    if (typeof list[0] === 'object') {
      const items = Array.from({ length: Math.min(n, 3) }, (_, i) => `\n${indent}- ${yaml(list[i], `${indent}  `).trimStart()}`);
      return items.join('') + (n > 3 ? `\n${indent}# ${n - 3} more` : '');
    }
    let zeros = n > 4;
    for (let i = 0; zeros && i < n; i++) zeros = list[i] === 0;
    if (zeros) return `[0, ...]  # ${n} zeros`;
    const start = Array.from({ length: Math.min(n, 12) }, (_, i) => yaml(list[i])).join(', ');
    return n > 12 ? `[${start}, ...]  # ${n} values` : `[${start}]`;
  }
  const entries = Object.entries(value);
  if (entries.length === 0) return '{}';
  if (indent && entries.length <= 4 && entries.every(([, v]) => typeof v === 'number')) {
    return `{${entries.map(([k, v]) => `${k}: ${number(v as number)}`).join(', ')}}`;
  }
  return entries.map(([k, v]) => {
    const text = yaml(v, `${indent}  `), nested = text.includes(': ') && typeof v === 'object' && !text.startsWith('{');
    return `\n${indent}${k}:${nested && !text.startsWith('\n') ? '\n' : text.startsWith('\n') ? '' : ' '}${text}`;
  }).join('').slice(indent ? 0 : 1);
}

type Simple = number | string | boolean;

/** An input for one plain value: a switch, a slider with a number, or a box to type in. */
function field(key: string, label: string, value: Simple, range: { min?: number; max?: number }, change: (value: Simple) => void) {
  const { min, max } = range;
  if (typeof value === 'boolean') {
    const box = h('input', { type: 'checkbox', role: 'switch', 'data-key': key, checked: value, onchange: () => change(box.checked) });
    return { el: h('label', { class: 'ros-field' }, h('span', {}, label), box), set: (v: Simple) => { box.checked = v === true; } };
  }
  if (typeof value === 'string' || min === undefined || max === undefined) {
    const numeric = typeof value === 'number';
    const box = h('input', {
      type: numeric ? 'number' : 'text', step: 'any', min, max, value, 'data-key': key,
      onchange: () => change(numeric ? box.valueAsNumber : box.value),
    });
    return {
      el: h('label', { class: 'ros-field' }, h('span', {}, label), box),
      set: (v: Simple) => { if (document.activeElement !== box) box.value = String(v); },
    };
  }
  const step = 10 ** Math.floor(Math.log10((max - min) / 20)), digits = Math.max(0, -Math.log10(step));
  const slider = h('input', { type: 'range', min, max, step, value, 'data-key': key, oninput: () => change(slider.valueAsNumber) });
  const shown = h('output', {}, value.toFixed(digits));
  return {
    el: h('label', { class: 'ros-field' }, h('span', {}, label), slider, shown),
    set: (v: Simple) => {
      if (slider.valueAsNumber !== v) slider.value = String(v);
      setText(shown, Number(v).toFixed(digits));
    },
  };
}

// Graph: nodes on the left, topics on the right, arrows between them

const ROW = 52, SVG = 'http://www.w3.org/2000/svg';

function graphView({ ros, show }: Panel): View {
  const nodes = shownNodes(ros), topics = shownTopics(ros);
  if (nodes.length === 0) return { el: empty('No nodes yet.') };
  // Topics next to the nodes that use them, so that few arrows cross.
  const height = (t: Topic) => {
    const rows = [...t.publishers, ...t.subscriptions].filter(visible).map((e) => nodes.indexOf(e.node));
    return rows.reduce((a, b) => a + b, 0) / rows.length;
  };
  topics.sort((a, b) => height(a) - height(b));

  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = `<defs>${['', 'live', 'bad'].map((kind) => `<marker id="ros-tip${kind}" class="tip ${kind}" viewBox="0 0 8 8" refX="7"
    refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L8 4L0 8Z"/></marker>`).join('')}</defs>`;
  const y = (i: number, n: number) => (i + 0.5 + (Math.max(nodes.length, topics.length) - n) / 2) * ROW;
  interface Edge { path: SVGPathElement; topic: Topic; node: RosNode; out: boolean; bad: boolean; from: number; to: number; seen: number; quiet: number }
  const edges: Edge[] = [];
  topics.forEach((topic, t) => {
    const add = (node: RosNode, out: boolean, bad: boolean) => {
      if (edges.some((e) => e.topic === topic && e.node === node && e.out === out)) return;
      const path = svg.appendChild(document.createElementNS(SVG, 'path'));
      const shift = out ? -5 : 5, a = y(nodes.indexOf(node), nodes.length) + shift, b = y(t, topics.length) + shift;
      edges.push({ path, topic, node, out, bad, from: out ? a : b, to: out ? b : a, seen: topic.count, quiet: 99 });
    };
    const publishers = topic.publishers.filter(visible);
    for (const p of publishers) add(p.node, true, false);
    for (const s of topic.subscriptions.filter(visible)) {
      add(s.node, false, publishers.length > 0 && publishers.every((p) => qosProblem(p.qos, s.qos)));
    }
  });

  const place = (i: number, n: number) => `top: ${y(i, n) - 20}px`;
  const boxes = nodes.map((node, i) => h('button', {
    type: 'button', class: 'graph-node', style: place(i, nodes.length), title: node.name, 'data-key': node.name,
    onclick: () => { select(kept.node === node.name ? '' : node.name); },
  }, node.name));
  const chips = topics.map((topic, i) => h('button', {
    type: 'button', class: 'graph-topic', style: place(i, topics.length), title: topic.name, 'data-key': topic.name,
    'aria-label': `Topic ${topic.name}: show messages`,
    onclick: () => { kept.topic = topic.name; show('topics'); },
  }, topic.name));
  const drawing = h('div', { class: 'ros-graph', style: `height: ${Math.max(nodes.length, topics.length) * ROW}px` }, svg, ...boxes, ...chips);
  const about = h('p', { class: 'ros-about', 'aria-live': 'polite' });

  const describe = (node: RosNode) => {
    const list = (what: string, names: string[]) => names.length ? `${what} ${[...new Set(names)].join(', ')}.` : '';
    const mine = <T extends { node: RosNode; name: string }>(all: Iterable<T>) => [...all].filter((s) => s.node === node).map((s) => s.name);
    return [
      `${node.name}.`,
      list('Publishes', topics.filter((t) => t.publishers.some((p) => p.node === node)).map((t) => t.name)),
      list('Listens to', topics.filter((t) => t.subscriptions.some((s) => s.node === node)).map((t) => t.name)),
      list('Service', mine(ros.services.values())), list('Action', mine(ros.actions.values())),
    ].filter(Boolean).join(' ');
  };
  const select = (name: string) => {
    kept.node = name;
    const chosen = nodes.find((n) => n.name === name);
    boxes.forEach((box, i) => box.setAttribute('aria-pressed', String(nodes[i] === chosen)));
    for (const e of edges) e.path.classList.toggle('dim', chosen !== undefined && e.node !== chosen);
    chips.forEach((chip, i) => chip.classList.toggle('dim', chosen !== undefined && !edges.some((e) => e.node === chosen && e.topic === topics[i])));
    about.textContent = chosen ? describe(chosen) : 'Boxes on the left are nodes, on the right topics. Arrows show where messages go. Pick a node to see what it does, or a topic to read its messages.';
  };
  select(kept.node);

  const resizer = new ResizeObserver(() => {
    const width = drawing.clientWidth, left = width * 0.38 + 3, right = width * 0.58 - 3, bend = (right - left) / 2;
    svg.setAttribute('viewBox', `0 0 ${width} ${drawing.clientHeight}`);
    for (const { path, out, from, to } of edges) {
      const [x0, x1, k] = out ? [left, right, bend] : [right, left, -bend];
      path.setAttribute('d', `M${x0} ${from}C${x0 + k} ${from} ${x1 - k} ${to} ${x1} ${to}`);
    }
  });
  resizer.observe(drawing);

  return {
    el: h('div', {}, drawing, about, edges.some((e) => e.bad) && h('p', { class: 'ros-warning' }, 'A dashed red arrow means that the QoS settings do not match, so nothing arrives. The Topics tab says why.')),
    refresh() {
      for (const e of edges) {
        e.quiet = e.topic.count === e.seen ? e.quiet + 1 : 0;
        e.seen = e.topic.count;
        const kind = e.bad ? 'bad' : e.quiet < 12 ? 'live' : '';
        if (e.path.dataset.kind === kind) continue;
        e.path.dataset.kind = kind;
        e.path.setAttribute('marker-end', `url(#ros-tip${kind})`);
      }
    },
    dispose: () => resizer.disconnect(),
  };
}

// Topics

const qosText = (q: Qos) => `${q.reliability}, ${q.durability}, depth ${q.depth}`;

function topicsView({ ros, node }: Panel): View {
  const topics = shownTopics(ros);
  let echo: Subscription<object> | undefined, live: HTMLElement | undefined;
  const rows = topics.map((topic) => {
    const rate = h('span', { class: 'ros-rate' }), problems = mismatches(topic);
    const detail = h('div', { class: 'ros-detail', id: `ros-echo${topic.name.replaceAll('/', '-')}` });
    const button = h('button', {
      type: 'button', class: 'ros-row', 'data-key': topic.name, 'aria-controls': detail.id,
      onclick: () => open(kept.topic === topic.name ? '' : topic.name),
    }, h('span', { class: 'ros-name' }, topic.name), rate, h('span', { class: 'ros-type' }, topic.type),
    problems.length > 0 && h('span', { class: 'ros-warning' }, 'QoS mismatch'));
    return { topic, rate, problems, detail, button, el: h('li', {}, button, detail), count: topic.count, since: ros.time, hz: -1 };
  });

  const open = (name: string) => {
    kept.topic = name;
    echo?.destroy();
    echo = live = undefined;
    for (const { topic, detail, button, problems } of rows) {
      const chosen = topic.name === name;
      button.setAttribute('aria-expanded', String(chosen));
      detail.hidden = !chosen;
      detail.replaceChildren();
      if (!chosen) continue;
      echo = node.subscribe(topic.name, topic.type, null, listenQos(topic));
      const ends = (title: string, list: Topic['publishers'] | Topic['subscriptions']) => h('div', {}, h('h4', {}, title),
        h('ul', {}, ...list.filter(visible).map((e) => h('li', {}, mono(e.node.name), ` ${qosText(e.qos)}`)),
          !list.some(visible) && h('li', {}, 'nobody')));
      live = h('pre', { tabindex: 0, 'aria-label': `Newest message on ${topic.name}`, 'data-key': `${topic.name} message` });
      detail.append(...problems.map((p) => h('p', { class: 'ros-warning' }, p)), live,
        ends('Published by', topic.publishers), ends('Heard by', topic.subscriptions));
    }
  };
  open(kept.topic);

  return {
    el: rows.length ? h('ul', { class: 'ros-list' }, ...rows.map((r) => r.el)) : empty('No topics yet.'),
    refresh() {
      for (const row of rows) {
        const dt = ros.time - row.since;
        if (row.hz < 0 && ros.time > 0) row.hz = row.topic.count / ros.time;
        if (dt >= 2) {
          row.hz = (row.topic.count - row.count) / dt;
          row.count = row.topic.count;
          row.since = ros.time;
        }
        setText(row.rate, row.hz > 0 ? `${row.hz < 9.95 ? row.hz.toFixed(1) : Math.round(row.hz)} Hz` : row.topic.count ? 'quiet' : 'no messages');
      }
      if (live) setText(live, echo?.latest ? yaml(echo.latest) : 'Waiting for a message.');
    },
    dispose: () => echo?.destroy(),
  };
}

// Services and actions

function callsView({ ros, node }: Panel): View {
  const serviceCard = (server: ServiceServer) => {
    const request = serviceShape(server.type).request() as Record<string, unknown>;
    const fields = Object.entries(request)
      .filter((entry): entry is [string, Simple] => typeof entry[1] !== 'object')
      .map(([name, value]) => field(`${server.name} ${name}`, name, value, {}, (v) => { request[name] = v; }).el);
    const answer = h('pre', { 'aria-live': 'polite' }), calls = h('span', { class: 'ros-rate' });
    const call = () => { if (server.node.alive) node.client(server.name, server.type).call(request); };
    return {
      el: h('li', { class: 'ros-card' }, h('span', { class: 'ros-name' }, server.name), calls, h('span', { class: 'ros-type' }, `${server.type} on ${server.node.name}`),
        ...fields, h('button', { type: 'button', class: 'ros-button', 'data-key': server.name, onclick: call }, 'Call'), answer),
      refresh() {
        setText(calls, server.calls === 1 ? '1 call' : `${server.calls} calls`);
        answer.hidden = server.lastResponse === null;
        if (server.lastResponse) setText(answer, yaml(server.lastResponse));
      },
    };
  };
  const services = [...ros.services.values()].map(serviceCard);
  const actions = [...ros.actions.values()].map((server) => {
    const status = h('span', { class: 'ros-chip' }), text = h('pre', {});
    const cancel = h('button', {
      type: 'button', class: 'ros-button', 'data-key': server.name, onclick: () => ros.post({ deliver: () => server.requestCancel() }),
    }, 'Cancel goal');
    return {
      el: h('li', { class: 'ros-card' }, h('span', { class: 'ros-name' }, server.name), status,
        h('span', { class: 'ros-type' }, `${server.type} on ${server.node.name}`), text, cancel),
      refresh() {
        const { last } = server;
        setText(status, last?.status ?? 'no goal yet');
        status.dataset.status = last?.status ?? '';
        cancel.disabled = server.active?.status !== 'executing';
        text.hidden = last === null;
        if (last) setText(text, server.active ? `feedback:\n  ${yaml(last.client.feedback, '  ').trimStart()}` : `result:\n  ${yaml(last.client.result, '  ').trimStart()}`);
      },
    };
  });
  const refresh = () => { for (const card of [...services, ...actions]) card.refresh(); };
  return {
    el: h('div', {},
      h('h3', {}, 'Services'), h('p', { class: 'ros-about' }, 'One question, one answer.'),
      services.length ? h('ul', { class: 'ros-list' }, ...services.map((s) => s.el)) : empty('No services here.'),
      h('h3', {}, 'Actions'), h('p', { class: 'ros-about' }, 'For jobs that take time: a goal, news on the way, then a result.'),
      actions.length ? h('ul', { class: 'ros-list' }, ...actions.map((a) => a.el)) : empty('No actions here.')),
    refresh,
  };
}

// Parameters

function parametersView({ ros }: Panel): View {
  const live: (() => void)[] = [];
  const row = (node: RosNode, parameter: Parameter) => {
    const { name, options: { min, max, description } } = parameter;
    const refused = h('p', { class: 'ros-warning', role: 'alert', hidden: true });
    const input = field(`${node.name} ${name}`, name, parameter.value, { min, max }, (value) => {
      const { reason } = parameter.set(value);
      refused.hidden = !reason;
      refused.textContent = reason && `Refused: ${reason}.`;
    });
    live.push(() => input.set(parameter.value));
    return h('li', {}, input.el, description && h('p', { class: 'ros-about' }, description), refused);
  };
  const groups = shownNodes(ros).filter((n) => n.parameters.size > 0).map((node) => h('section', { class: 'ros-card' },
    h('h3', {}, node.name), h('ul', {}, ...[...node.parameters.values()].map((p) => row(node, p)))));
  return {
    el: groups.length
      ? h('div', {}, h('p', { class: 'ros-about' }, 'Settings of the nodes. A change works at once, until you restart the challenge.'), ...groups)
      : empty('No node here has parameters.'),
    refresh() { for (const update of live) update(); },
  };
}

// Frames

function framesView({ ros }: Panel): View {
  const tf = new TfBuffer(ros.node('_inspector_tf')), el = h('div', {});
  const euler = new Euler(0, 0, 0, 'ZYX');
  let shape = '-', live: { frame: string; el: HTMLElement }[] = [];

  const build = () => {
    live = [];
    const children = new Map<string, string[]>();
    for (const { name, parent } of tf.frames.values()) children.set(parent, [...children.get(parent) ?? [], name]);
    const branch = (name: string): HTMLElement => {
      const frame = tf.frames.get(name), text = h('span', { class: 'ros-type' });
      if (frame) live.push({ frame: name, el: text });
      const below = children.get(name) ?? [];
      return h('li', {}, h('div', {}, h('span', { class: 'ros-name' }, name), frame && h('span', { class: 'ros-chip' }, frame.fixed ? 'fixed' : 'moves'), text),
        below.length > 0 && h('ul', {}, ...below.map(branch)));
    };
    const tops = [...children.keys()].filter((name) => !tf.frames.has(name));
    el.replaceChildren(...(tops.length
      ? [h('p', { class: 'ros-about' }, 'Every frame says where it is, seen from the frame above it.'), h('ul', { class: 'ros-tree' }, ...tops.map(branch))]
      : [empty('No frames heard on /tf or /tf_static yet.')]));
  };
  return {
    el,
    refresh() {
      const now = [...tf.frames.values()].map((f) => `${f.parent}>${f.name}${f.fixed}`).join();
      if (now !== shape) {
        shape = now;
        build();
      }
      for (const { frame, el: text } of live) {
        const { pos, quat } = tf.frames.get(frame)!.transform;
        euler.setFromQuaternion(quat);
        const turns = ([['yaw', euler.z], ['pitch', euler.y], ['roll', euler.x]] as const)
          .map(([name, angle]) => [name, Math.round(angle * 180 / Math.PI)] as const).filter(([, angle]) => angle !== 0);
        setText(text, `x ${pos.x.toFixed(2)}  y ${pos.y.toFixed(2)}  z ${pos.z.toFixed(2)} m${turns.map(([name, angle]) => `, ${name} ${angle}°`).join('')}`);
      }
    },
    dispose: () => tf.destroy(),
  };
}

// Bridge to a real robot

let robotTopics: { topic: string; type: MessageType }[] = [];
let robotNote = '';

function bridgeView({ ros, show }: Panel): View {
  bridge ??= new Rosbridge({ securePage: location.protocol === 'https:' });
  const link = bridge;
  link.attach(ros);
  const { status } = link;

  const list = async () => {
    robotNote = 'Asking for its topics.';
    show('bridge');
    try {
      robotTopics = await link.remoteTopics();
      robotNote = robotTopics.length ? '' : 'It has no topics with a type this game knows.';
    } catch (error) {
      robotTopics = [];
      robotNote = `Its topics are unknown (${(error as Error).message}). You can still use the topics of this game.`;
    }
    link.version++; // draws the list, if this tab is still open
  };

  const url = h('input', { type: 'url', value: kept.url, 'data-key': 'url', spellcheck: 'false', autocapitalize: 'off', disabled: status !== 'off', oninput: () => { kept.url = url.value.trim(); } });
  const form = h('form', {
    class: 'ros-connect',
    novalidate: true,
    onsubmit: (e: Event) => {
      e.preventDefault();
      if (status === 'off') link.connect(kept.url);
      else link.disconnect();
    },
  }, h('label', {}, h('span', {}, 'Address of rosbridge'), url),
  h('button', { class: 'ros-button', 'data-key': 'connect' }, status === 'off' ? 'Connect' : status === 'connecting' ? 'Cancel' : 'Disconnect'));

  const known = new Map<string, { topic: string; type: MessageType; here: boolean; there: boolean }>();
  for (const { topic, type } of link.links.values()) known.set(topic, { topic, type, here: false, there: false });
  for (const { name, type, publishers, subscriptions } of shownTopics(ros)) {
    const here = [...publishers, ...subscriptions].some((e) => visible(e) && !link.owns(e.node));
    if (here) known.set(name, { topic: name, type, here, there: false });
  }
  for (const { topic, type } of robotTopics) {
    const old = known.get(topic);
    if (!old) known.set(topic, { topic, type, here: false, there: true });
    else if (old.type === type) old.there = true;
  }
  const counters: { topic: string; el: HTMLElement }[] = [];
  const rows = status !== 'on' ? [] : [...known.values()].map(({ topic, type, here, there }) => {
    const chosen = link.links.get(topic)?.direction ?? 'off', count = h('span', { class: 'ros-rate' });
    counters.push({ topic, el: count });
    const pick = h('select', {
      'data-key': `mirror ${topic}`, 'aria-label': `Mirror ${topic}`,
      onchange: () => {
        if (pick.value === 'off') link.unlink(topic);
        else link.link(topic, type, pick.value as Direction);
      },
    }, ...([['off', 'Off'], ['send', 'Send to robot'], ['receive', 'Get from robot']] as const)
      .filter(([value]) => here || value !== 'send' || value === chosen).map(([value, text]) => h('option', { value, selected: value === chosen }, text)));
    return h('li', { class: 'ros-card' }, h('span', { class: 'ros-name' }, topic), count,
      h('span', { class: 'ros-type' }, `${type}${here && there ? ', on both sides' : there ? ', on the robot' : ''}`), pick);
  });

  return {
    el: h('div', {},
      h('p', { class: 'ros-about' }, 'Extra, for people with a real ROS 2 machine. The game never needs it. Start the other side with:'),
      h('pre', {}, 'ros2 launch rosbridge_server rosbridge_websocket_launch.xml'),
      h('p', { class: 'ros-about' }, 'Messages carry the time of the game, which starts at 0 again with every restart. While you send topics, the game sends that time as /clock. Your ROS nodes need this setting, or they reject the messages as too old:'),
      h('pre', {}, 'use_sim_time:=true'),
      form,
      h('p', { class: 'ros-status', role: 'status' }, h('span', { class: 'ros-chip', 'data-status': status === 'on' ? 'succeeded' : status === 'connecting' ? 'executing' : '' },
        { off: 'Not connected', connecting: 'Connecting', on: 'Connected' }[status])),
      link.error && h('p', { class: 'ros-warning', role: 'alert' }, link.error),
      status === 'on' && h('div', {},
        h('h3', {}, 'Mirror topics'),
        h('p', { class: 'ros-about' }, 'Each topic goes one way, so nothing echoes. Sending /cmd_vel can move a real robot: keep clear of it.'),
        h('button', { type: 'button', class: 'ros-button', 'data-key': 'list', onclick: () => void list() }, 'Ask the robot for its topics'),
        robotNote && h('p', { class: 'ros-about', role: 'status' }, robotNote),
        h('ul', { class: 'ros-list' }, ...rows))),
    refresh() {
      for (const { topic, el } of counters) {
        const mirrored = link.links.get(topic);
        setText(el, mirrored ? `${mirrored.count} ${mirrored.direction === 'send' ? 'sent' : 'received'}` : '');
      }
    },
  };
}
