/**
 * 回归测试沙箱：加载真实 js/auto_matcher.js，验证 applyFixes 的红框消除逻辑。
 *
 * 背景：ComfyUI 前端以 `widget.options.values.includes(widget.value)` 判定模型缺失，
 * 结果缓存在 missingModelStore 中，渲染层据此给 combo 控件画红框。旧实现只改
 * widget.value，红框要刷新网页后才消失。本脚本断言修复后的完整行为。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const repoRoot = path.resolve(__dirname, '..');
const sourcePath = path.join(repoRoot, 'js', 'auto_matcher.js');
let source = fs.readFileSync(sourcePath, 'utf8');

// 去掉 ESM import（沙箱里用 mock 注入 app / api）。
source = source.replace(/^\s*import[^\n]*\n/gm, '');
// 暴露内部函数供断言。
source += '\nglobalThis.__lkTest = { applyFixes, normalizeModelOption, findMissingModels };\n';

const dirtyCalls = [];
const refreshCalls = [];
const callbacks = [];

const appMock = {
    graph: {
        _nodes: [],
        getNodeById(id) {
            return this._nodes.find(n => n.id === id) || null;
        },
        setDirtyCanvas(dirty, foreground) {
            dirtyCalls.push([dirty, foreground]);
        },
    },
    registerExtension() {
        // 沙箱中不执行 setup()，只保留注册入口。
    },
    ui: {
        dialog: {
            show() {},
            close() {},
        },
    },
    refreshMissingModels(options) {
        refreshCalls.push(options);
        return Promise.resolve();
    },
};

const sandbox = {
    app: appMock,
    api: { fetchApi() { return Promise.resolve({ json: () => Promise.resolve({}) }); } },
    console,
    setTimeout,
    clearTimeout,
    setImmediate,
    process,
    localStorage: {
        getItem: () => null,
        setItem: () => {},
    },
    navigator: { clipboard: { writeText() {} } },
    MutationObserver: class {
        observe() {}
        disconnect() {}
    },
    document: {
        body: { appendChild() {} },
        createElement: () => ({
            style: { cssText: '', setProperty() {} },
            dataset: {},
            appendChild() {},
            addEventListener() {},
            remove() {},
        }),
        addEventListener() {},
        getElementById: () => null,
    },
    window: { innerWidth: 1280, innerHeight: 800 },
};
sandbox.globalThis = sandbox;

vm.createContext(sandbox);
vm.runInContext(source, sandbox, { filename: sourcePath });

const { applyFixes, findMissingModels } = sandbox.__lkTest;

// 用例1：基础场景——新值不在 options 中，需登记、写回、回调、触发重扫。
const newValue = '06_ideogram4\\ideogram_4.6_int8_convrot.safetensors';
const widget1 = {
    name: 'unet_name',
    type: 'combo',
    value: 'missing_unet.safetensors',
    options: { values: ['other.safetensors'] },
    callback(v) { callbacks.push(v); },
};
appMock.graph._nodes = [{ id: 1, type: 'UNETLoader', widgets: [widget1] }];

applyFixes([{ id: 1, widget_name: 'unet_name', new_value: newValue }]);

assert(widget1.value === newValue, '用例1：widget.value 应更新为新模型名');
assert(
    widget1.options.values.includes(newValue),
    '用例1：新值必须登记进 options.values，否则 ComfyUI 仍判为缺失'
);
assert(callbacks.length === 1 && callbacks[0] === newValue, '用例1：节点回调应被调用');
assert(
    refreshCalls.length === 1 &&
    refreshCalls[0].silent === true &&
    refreshCalls[0].reloadDefs === false,
    '用例1：应触发一次静默、不重载节点定义的缺失模型重扫'
);
assert(dirtyCalls.length === 1, '用例1：应刷新画布');
assert(
    findMissingModels().length === 0,
    '用例1：应用后 findMissingModels 不应再检出该模型'
);

// 用例2：选项中已存在等价路径（仅分隔符不同）——应复用，不重复插入。
const existingOption = '06_ideogram4/ideogram_4.6_int8_convrot.safetensors';
const widget2 = {
    name: 'lora_name',
    type: 'combo',
    value: 'missing_lora.safetensors',
    options: { values: [existingOption] },
    callback(v) { callbacks.push(v); },
};
appMock.graph._nodes = [{ id: 2, type: 'LoraLoader', widgets: [widget2] }];
refreshCalls.length = 0;
callbacks.length = 0;

applyFixes([{ id: 2, widget_name: 'lora_name', new_value: newValue }]);

assert(widget2.options.values.length === 1, '用例2：不应重复插入等价路径选项');
assert(
    widget2.value === existingOption,
    '用例2：应复用已有选项字符串，确保 options.includes(value) 为 true'
);
assert(callbacks[0] === existingOption, '用例2：回调应收到最终采用的值');
assert(refreshCalls.length === 1, '用例2：应触发重扫');

// 用例3：节点/控件不存在时安全跳过，不触发重扫。
appMock.graph._nodes = [];
refreshCalls.length = 0;
applyFixes([{ id: 999, widget_name: 'x', new_value: 'a.safetensors' }]);
assert(refreshCalls.length === 0, '用例3：无有效应用时不应触发重扫');

// 用例4：旧版 ComfyUI 没有 refreshMissingModels 时应优雅降级。
const savedRefresh = appMock.refreshMissingModels;
delete appMock.refreshMissingModels;
const widget4 = {
    name: 'vae_name',
    type: 'combo',
    value: 'missing.safetensors',
    options: { values: [] },
};
appMock.graph._nodes = [{ id: 4, type: 'VAELoader', widgets: [widget4] }];
let threw = false;
try {
    applyFixes([{ id: 4, widget_name: 'vae_name', new_value: 'vae.safetensors' }]);
} catch (e) {
    threw = true;
}
assert(!threw, '用例4：缺少新 API 时应优雅降级');
assert(widget4.options.values.includes('vae.safetensors'), '用例4：选项登记仍应生效');
appMock.refreshMissingModels = savedRefresh;

// 用例5：重扫返回 rejected Promise 时应被内部捕获，不产生未处理拒绝。
let unhandled = null;
const onUnhandled = (reason) => { unhandled = reason; };
process.on('unhandledRejection', onUnhandled);
appMock.graph._nodes = [{
    id: 5,
    type: 'CLIPLoader',
    widgets: [{
        name: 'clip_name',
        type: 'combo',
        value: 'old.safetensors',
        options: { values: [] },
    }],
}];
appMock.refreshMissingModels = () => Promise.reject(new Error('模拟刷新失败'));
applyFixes([{ id: 5, widget_name: 'clip_name', new_value: 'clip.safetensors' }]);

// 用例6：节点 callback 抛错时，红框清除逻辑（dirty + 重扫）仍须执行。
const widget6 = {
    name: 'unet_name',
    type: 'combo',
    value: 'old.safetensors',
    options: { values: [] },
    callback() { throw new Error('模拟节点回调异常'); },
};
appMock.graph._nodes = [{ id: 6, type: 'UNETLoader', widgets: [widget6] }];
refreshCalls.length = 0;
dirtyCalls.length = 0;
appMock.refreshMissingModels = (o) => { refreshCalls.push(o); return Promise.resolve(); };
let threwInCase6 = false;
try {
    applyFixes([{ id: 6, widget_name: 'unet_name', new_value: 'fixed.safetensors' }]);
} catch (e) {
    threwInCase6 = true;
}
assert(!threwInCase6, '用例6：节点回调异常不应向外抛出');
assert(widget6.value === 'fixed.safetensors', '用例6：值仍应写回');
assert(widget6.options.values.includes('fixed.safetensors'), '用例6：选项仍应登记');
assert(dirtyCalls.length === 1, '用例6：回调异常后仍须刷新画布');
assert(refreshCalls.length === 1, '用例6：回调异常后仍须触发重扫清红框');

setImmediate(() => {
    process.removeListener('unhandledRejection', onUnhandled);
    assert(unhandled === null, '用例5：重扫失败不应产生未处理的 Promise 拒绝');
    console.log('ALL_TESTS_PASSED');
});

function assert(condition, message) {
    if (!condition) {
        console.error('ASSERT FAILED: ' + message);
        process.exitCode = 1;
        throw new Error(message);
    }
}
