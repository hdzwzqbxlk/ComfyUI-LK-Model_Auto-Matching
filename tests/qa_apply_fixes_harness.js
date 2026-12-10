/** 第二层 QA 独立行为验证：真实源码 + 独立 mock，不依赖工程师 harness。 */
const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const sourcePath = path.resolve(__dirname, '..', 'js', 'auto_matcher.js');
const source = fs.readFileSync(sourcePath, 'utf8')
    .replace(/^\s*import[^\n]*\n/gm, '')
    + '\nglobalThis.__qa = { applyFixes };';

function load() {
    const calls = { refresh: [], dirty: [], callbacks: [], warnings: [] };
    const app = {
        graph: {
            nodes: [],
            getNodeById(id) { return this.nodes.find(n => n.id === id); },
            setDirtyCanvas(...args) { calls.dirty.push(args); },
        },
        registerExtension() {},
        refreshMissingModels(options) {
            calls.refresh.push(options);
            return Promise.resolve();
        },
    };
    const sandbox = {
        app,
        api: {},
        console: { log() {}, warn(...args) { calls.warnings.push(args); } },
        setTimeout, clearTimeout, setImmediate,
        navigator: {}, document: {}, window: {},
        localStorage: { getItem() { return null; } },
    };
    sandbox.globalThis = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(source, sandbox, { filename: sourcePath });
    return { applyFixes: sandbox.__qa.applyFixes, app, calls };
}

function node(id, name, values, callback) {
    const widget = { name, value: 'missing.safetensors', options: { values }, callback };
    return { widget, node: { id, widgets: [widget] } };
}

// 真实源码加载、严格参数、路径等价复用。
{
    const { applyFixes, app, calls } = load();
    const existing = '06_ideogram4/xxx.safetensors';
    const { widget, node: n } = node(1, 'unet_name', [existing], v => calls.callbacks.push(v));
    app.graph.nodes = [n];
    applyFixes([{ id: 1, widget_name: 'unet_name', new_value: '06_ideogram4\\xxx.safetensors' }]);
    assert.equal(widget.options.values.length, 1);
    assert.equal(widget.value, existing);
    assert.deepEqual(calls.callbacks, [existing]);
    assert.equal(calls.refresh.length, 1);
    assert.deepEqual(Object.keys(calls.refresh[0]).sort(), ['reloadDefs', 'silent']);
    assert.equal(calls.refresh[0].silent, true);
    assert.equal(calls.refresh[0].reloadDefs, false);
    assert.deepEqual(calls.dirty, [[true, true]]);
}

// 同一 match 连续应用两次：幂等，不重复 push；无效匹配不阻断有效项。
{
    const { applyFixes, app, calls } = load();
    const { widget, node: n } = node(2, 'ckpt_name', []);
    app.graph.nodes = [n];
    const matches = [
        { id: 999, widget_name: 'ckpt_name', new_value: 'bad.safetensors' },
        { id: 2, widget_name: 'not_exists', new_value: 'bad.safetensors' },
        { id: 2, widget_name: 'ckpt_name', new_value: 'new.safetensors' },
    ];
    applyFixes(matches);
    applyFixes([matches[2]]);
    assert.deepEqual(widget.options.values, ['new.safetensors']);
    assert.equal(widget.value, 'new.safetensors');
    assert.equal(calls.refresh.length, 2);
}

// options.values 非数组时不写 options，但其余写回逻辑不抛错。
{
    const { applyFixes, app, calls } = load();
    const widget = { name: 'x', value: 'old', options: { values: 'not-array' } };
    app.graph.nodes = [{ id: 3, widgets: [widget] }];
    assert.doesNotThrow(() => applyFixes([{ id: 3, widget_name: 'x', new_value: 'new' }]));
    assert.equal(widget.value, 'new');
    assert.equal(calls.refresh.length, 1);
}

// 旧版无 refreshMissingModels：不抛错。
{
    const { applyFixes, app } = load();
    delete app.refreshMissingModels;
    app.graph.nodes = [node(4, 'x', []).node];
    assert.doesNotThrow(() => applyFixes([{ id: 4, widget_name: 'x', new_value: 'new' }]));
}

// 重扫同步抛错与异步拒绝均被捕获。
{
    const { applyFixes, app, calls } = load();
    app.graph.nodes = [node(5, 'x', []).node];
    app.refreshMissingModels = () => { throw new Error('sync failure'); };
    assert.doesNotThrow(() => applyFixes([{ id: 5, widget_name: 'x', new_value: 'new' }]));
    app.refreshMissingModels = () => Promise.reject(new Error('async failure'));
    assert.doesNotThrow(() => applyFixes([{ id: 5, widget_name: 'x', new_value: 'new' }]));
    setImmediate(() => assert.equal(calls.warnings.length, 2));
}

// callback 抛错应被隔离，不能阻断红框清除所需的画布刷新与缺失模型重扫。
{
    const { applyFixes, app, calls } = load();
    const widget = { name: 'x', value: 'old', options: { values: [] }, callback() { throw new Error('callback failure'); } };
    app.graph.nodes = [{ id: 6, widgets: [widget] }];
    assert.doesNotThrow(() => applyFixes([{ id: 6, widget_name: 'x', new_value: 'new' }]));
    assert.equal(widget.value, 'new');
    assert.deepEqual(widget.options.values, ['new']);
    assert.equal(calls.refresh.length, 1);
    assert.deepEqual(calls.dirty, [[true, true]]);
    assert.equal(calls.warnings.length, 1);
}

console.log('QA_INDEPENDENT_TESTS_PASSED');
