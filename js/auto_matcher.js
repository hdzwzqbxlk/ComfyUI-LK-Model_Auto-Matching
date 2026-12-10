import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";

let PROJECT_VERSION = "3.6.2"; // Default fallback

app.registerExtension({
    name: "Comfy.AutoModelMatcher",
    async setup() {
        // [Sync] Fetch version from backend to ensure UI matches project
        try {
            const resp = await api.fetchApi("/auto-matcher/get-config");
            const config = await resp.json();
            if (config && config.version) {
                PROJECT_VERSION = config.version;
            }
        } catch (e) {
            console.warn("[AutoMatch] Failed to sync version:", e);
        }

        // 创建悬浮条容器 (仿 BizyAir 风格)
        const floater = document.createElement("div");
        floater.id = "lk-automatch-floater";
        floater.className = "lk-automatch-bar";

        // 使用 Glassmorphism 样式
        floater.style.cssText = `
            position: fixed;
            top: 20px;
            left: 50%;
            transform: translateX(-50%);
            z-index: 9000;
            background: rgba(30, 30, 30, 0.85); /* 深色磨砂背景 */
            backdrop-filter: blur(12px);
            -webkit-backdrop-filter: blur(12px);
            border: 1px solid rgba(255, 255, 255, 0.15);
            border-radius: 999px; /* Pill shape */
            padding: 6px 16px;
            display: flex;
            align-items: center;
            gap: 12px;
            box-shadow: 0 8px 20px rgba(0, 0, 0, 0.4);
            transition: all 0.3s ease;
            cursor: move; /* 指示可拖拽 */
            user-select: none;
            color: white;
            font-family: sans-serif;
            min-width: 200px;
            justify-content: center;
        `;

        // 添加拖拽逻辑
        let isDragging = false;
        let startX, startY, initialLeft, initialTop;

        floater.addEventListener("mousedown", (e) => {
            if (e.target.tagName === "BUTTON" || e.target.closest("button")) return;
            isDragging = true;

            // 计算当前 transform 的偏移量或直接改用 left/top 定位
            // 为了简单稳健，拖拽开始时我们切换为绝对定位计算
            const rect = floater.getBoundingClientRect();

            // 清除 transform 居中，转为 absolute layout
            floater.style.transform = "none";
            floater.style.left = `${rect.left}px`;
            floater.style.top = `${rect.top}px`;

            startX = e.clientX;
            startY = e.clientY;
            initialLeft = rect.left;
            initialTop = rect.top;

            floater.style.cursor = "grabbing";
            floater.style.transition = "none"; // Fix: Disable transition for instant drag response
        });

        document.addEventListener("mousemove", (e) => {
            if (!isDragging) return;
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;
            floater.style.left = `${initialLeft + dx}px`;
            floater.style.top = `${initialTop + dy}px`;
        });

        document.addEventListener("mouseup", () => {
            if (isDragging) {
                isDragging = false;
                floater.style.cursor = "move";
                floater.style.transition = "all 0.3s ease"; // Restore transition
            }
        });

        // --- Logo / Title ---
        const titleSpan = document.createElement("span");
        titleSpan.innerHTML = `<span style="color: #64b5f6; font-weight: 800;">LK</span> Auto Match <span style="color: #888; font-size: 11px;">v${PROJECT_VERSION}</span>`;
        titleSpan.style.fontSize = "14px";
        titleSpan.style.fontWeight = "600";
        titleSpan.style.marginRight = "8px";
        titleSpan.style.pointerEvents = "none";

        // --- 核心按钮: 魔法棒 (Auto Match) ---
        const autoMatchBtn = document.createElement("button");
        autoMatchBtn.id = "lk-auto-match-btn";
        autoMatchBtn.innerHTML = `🪄 Start`;
        autoMatchBtn.title = "扫描丢失模型并自动匹配 (Shift+点击: 强制刷新在线搜索)";
        autoMatchBtn.style.cssText = `
            background: linear-gradient(135deg, #64b5f6 0%, #42a5f5 100%);
            color: white;
            border: none;
            border-radius: 20px;
            padding: 6px 16px;
            font-size: 13px;
            font-weight: 600;
            cursor: pointer;
            box-shadow: 0 2px 5px rgba(66, 165, 245, 0.3);
            transition: transform 0.1s, box-shadow 0.2s;
            display: flex;
            align-items: center;
            gap: 6px;
        `;
        autoMatchBtn.onmousedown = () => autoMatchBtn.style.transform = "scale(0.95)";
        autoMatchBtn.onmouseup = () => autoMatchBtn.style.transform = "scale(1)";
        autoMatchBtn.onmouseenter = () => autoMatchBtn.style.boxShadow = "0 4px 10px rgba(66, 165, 245, 0.5)";
        autoMatchBtn.onmouseleave = () => autoMatchBtn.style.boxShadow = "0 2px 5px rgba(66, 165, 245, 0.3)";

        // --- 设置按钮 (Settings) ---
        const settingsBtn = document.createElement("button");
        settingsBtn.id = "lk-settings-btn";
        settingsBtn.innerHTML = `⚙️`;
        settingsBtn.title = "设置 (API Key)";
        settingsBtn.style.cssText = `
            background: rgba(255, 255, 255, 0.1);
            color: #ddd;
            border: 1px solid rgba(255, 255, 255, 0.2);
            border-radius: 50%;
            width: 32px;
            height: 32px;
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            transition: all 0.2s;
            font-size: 14px;
        `;
        settingsBtn.onmouseenter = () => {
            settingsBtn.style.background = "rgba(255, 255, 255, 0.2)";
            settingsBtn.style.color = "white";
        };
        settingsBtn.onmouseleave = () => {
            settingsBtn.style.background = "rgba(255, 255, 255, 0.1)";
            settingsBtn.style.color = "#ddd";
        };
        settingsBtn.onclick = () => showSettingsDialog();

        // --- 刷新按钮 ---
        const refreshBtn = document.createElement("button");
        refreshBtn.id = "lk-index-refresh-btn";
        refreshBtn.innerHTML = `🔄`;
        refreshBtn.title = "更新本地模型索引";
        refreshBtn.style.cssText = `
            background: rgba(255, 255, 255, 0.1);
            color: #ddd;
            border: 1px solid rgba(255, 255, 255, 0.2);
            border-radius: 50%;
            width: 32px;
            height: 32px;
            display: flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            transition: all 0.2s;
            font-size: 14px;
        `;
        refreshBtn.onmouseenter = () => {
            refreshBtn.style.background = "rgba(255, 255, 255, 0.2)";
            refreshBtn.style.color = "white";
        };
        refreshBtn.onmouseleave = () => {
            refreshBtn.style.background = "rgba(255, 255, 255, 0.1)";
            refreshBtn.style.color = "#ddd";
        };

        // --- 事件绑定 ---
        refreshBtn.onclick = async () => {
            // Animate spin
            refreshBtn.style.transition = "transform 1s linear";
            refreshBtn.style.transform = "rotate(360deg)";

            refreshBtn.disabled = true;
            try {
                const res = await api.fetchApi("/auto-matcher/refresh-index", { method: "POST" });
                const data = await res.json();
                if (data.status === "ok") {
                    app.ui.dialog.show(`✅ 索引更新完成\n数据库共 ${data.count} 个模型文件。`);
                } else {
                    app.ui.dialog.show("更新失败: " + data.error);
                }
            } catch (e) {
                app.ui.dialog.show("请求出错: " + e.message);
            } finally {
                setTimeout(() => {
                    refreshBtn.style.transition = "none";
                    refreshBtn.style.transform = "none";
                    refreshBtn.disabled = false;
                }, 1000);
            }
        };

        autoMatchBtn.onclick = async (e) => {
            await runAutoMatch(autoMatchBtn, e.shiftKey);
        };

        // --- 挂载 ---
        floater.appendChild(titleSpan);
        floater.appendChild(autoMatchBtn);
        floater.appendChild(refreshBtn);
        floater.appendChild(settingsBtn); // Add settings button
        document.body.appendChild(floater);
    }
});

async function showSettingsDialog() {
    const content = document.createElement("div");
    content.style.width = "400px";
    content.style.fontFamily = "'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
    content.style.background = "linear-gradient(145deg, #2a2a2a, #1e1e1e)";
    content.style.borderRadius = "12px";
    content.style.padding = "20px";
    content.style.boxShadow = "0 8px 32px rgba(0, 0, 0, 0.5)";
    content.style.border = "1px solid rgba(255, 255, 255, 0.1)";

    // 添加右上角关闭按钮
    const closeBtn = document.createElement("button");
    closeBtn.innerText = "✕";
    closeBtn.title = "Close";
    closeBtn.style.cssText = `
        position: absolute;
        top: 12px;
        right: 12px;
        background: transparent;
        border: none;
        color: rgba(255, 255, 255, 0.6);
        font-size: 16px;
        cursor: pointer;
        z-index: 10;
        padding: 4px;
        border-radius: 50%;
        width: 28px;
        height: 28px;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: all 0.2s ease;
    `;
    closeBtn.onmouseenter = () => {
        closeBtn.style.color = "white";
        closeBtn.style.background = "rgba(255, 255, 255, 0.1)";
    };
    closeBtn.onmouseleave = () => {
        closeBtn.style.color = "rgba(255, 255, 255, 0.6)";
        closeBtn.style.background = "transparent";
    };
    closeBtn.onclick = () => {
        // Find the specific modal container and hide/close it
        // ComfyUI usually appends .comfy-modal
        const modal = content.closest(".comfy-modal");
        if (modal) modal.style.display = "none";
    };
    content.appendChild(closeBtn);

    const h3 = document.createElement("h3");
    h3.innerHTML = `⚙️ 插件设置`;
    h3.style.color = "#eee";
    h3.style.marginTop = "0";
    h3.style.marginBottom = "5px";
    h3.style.fontSize = "18px";
    h3.style.borderBottom = "1px solid rgba(255,255,255,0.1)";
    h3.style.paddingBottom = "10px";
    content.appendChild(h3);

    const desc = document.createElement("p");
    desc.innerText = "配置 API Key 以解决 Civitai 搜索被拦截 (403 Forbidden) 的问题。";
    desc.style.color = "#aaa";
    desc.style.fontSize = "13px";
    desc.style.marginTop = "10px";
    desc.style.lineHeight = "1.4";
    content.appendChild(desc);

    // Form
    const formGroup = document.createElement("div");
    formGroup.style.marginBottom = "20px";
    formGroup.style.marginTop = "15px";

    const label = document.createElement("label");
    label.innerText = "Civitai API Key";
    label.style.display = "block";
    label.style.color = "#ddd";
    label.style.marginBottom = "8px";
    label.style.fontWeight = "600";
    label.style.fontSize = "13px";
    formGroup.appendChild(label);

    const inputContainer = document.createElement("div");
    inputContainer.style.position = "relative";

    const input = document.createElement("input");
    input.type = "password";
    input.placeholder = "Paste your API Key here...";
    input.style.width = "100%";
    input.style.boxSizing = "border-box";
    input.style.padding = "10px 40px 10px 12px"; // Extra padding for eye icon
    input.style.background = "rgba(0, 0, 0, 0.3)";
    input.style.border = "1px solid #444";
    input.style.color = "#eee";
    input.style.borderRadius = "6px";
    input.style.outline = "none";
    input.style.fontSize = "13px";
    input.style.fontFamily = "monospace";
    input.style.transition = "border-color 0.2s, background 0.2s";
    input.onfocus = () => {
        input.style.borderColor = "#64b5f6";
        input.style.background = "rgba(0, 0, 0, 0.5)";
    };
    input.onblur = () => input.style.borderColor = "#444";
    inputContainer.appendChild(input);

    // Eye Toggle Button
    const toggleBtn = document.createElement("button");
    toggleBtn.innerHTML = "👁️";
    toggleBtn.style.position = "absolute";
    toggleBtn.style.right = "8px";
    toggleBtn.style.top = "50%";
    toggleBtn.style.transform = "translateY(-50%)";
    toggleBtn.style.background = "transparent";
    toggleBtn.style.border = "none";
    toggleBtn.style.color = "#888";
    toggleBtn.style.cursor = "pointer";
    toggleBtn.style.fontSize = "16px";
    toggleBtn.style.padding = "4px";
    toggleBtn.style.display = "flex";
    toggleBtn.style.alignItems = "center";
    toggleBtn.style.justifyContent = "center";
    toggleBtn.title = "Show/Hide API Key";

    toggleBtn.onmouseover = () => toggleBtn.style.color = "#ccc";
    toggleBtn.onmouseout = () => toggleBtn.style.color = "#888";

    toggleBtn.onclick = () => {
        if (input.type === "password") {
            input.type = "text";
            toggleBtn.innerHTML = "👀"; // Open eye looks active
            toggleBtn.style.color = "#64b5f6";
        } else {
            input.type = "password";
            toggleBtn.innerHTML = "👁️"; // Closed/Normal eye
            toggleBtn.style.color = "#888";
        }
    };
    inputContainer.appendChild(toggleBtn);
    formGroup.appendChild(inputContainer);

    const helpLink = document.createElement("a");
    helpLink.href = "https://civitai.com/user/account";
    helpLink.target = "_blank";
    helpLink.innerText = "👉 Get API Key";
    helpLink.style.display = "block";
    helpLink.style.textAlign = "right";
    helpLink.style.marginTop = "6px";
    helpLink.style.fontSize = "12px";
    helpLink.style.color = "#64b5f6";
    helpLink.style.textDecoration = "none";
    helpLink.style.opacity = "0.8";
    formGroup.appendChild(helpLink);

    content.appendChild(formGroup);

    // Fetch existing config
    try {
        const res = await api.fetchApi("/auto-matcher/get-config");
        const config = await res.json();
        if (config.civitai_api_key) {
            input.value = config.civitai_api_key;
        }
    } catch (e) {
        console.error("Failed to load config", e);
    }

    // Button Container
    const btnContainer = document.createElement("div");
    btnContainer.style.display = "flex";
    btnContainer.style.gap = "12px";
    btnContainer.style.marginTop = "25px";
    content.appendChild(btnContainer);

    // Test Button
    const testBtn = document.createElement("button");
    testBtn.innerHTML = `
        <span style="font-size:14px; margin-right:6px;">🔌</span> 
        <span>Test Connection</span>
    `;
    testBtn.title = "测试 Civitai API Key 是否有效";
    testBtn.style.flex = "1";
    testBtn.style.display = "flex";
    testBtn.style.alignItems = "center";
    testBtn.style.justifyContent = "center";
    testBtn.style.padding = "10px";
    testBtn.style.background = "#37474f";
    testBtn.style.color = "#eceff1";
    testBtn.style.border = "1px solid #455a64";
    testBtn.style.borderRadius = "6px";
    testBtn.style.cursor = "pointer";
    testBtn.style.fontSize = "13px";
    testBtn.style.fontWeight = "600";
    testBtn.style.transition = "all 0.2s ease";

    testBtn.onmouseover = () => {
        testBtn.style.background = "#455a64";
    };
    testBtn.onmouseout = () => {
        testBtn.style.background = "#37474f";
    };

    testBtn.onclick = async () => {
        const key = input.value.trim();
        if (!key) {
            alert("请输入 API Key 后再测试");
            return;
        }
        const originalHTML = testBtn.innerHTML;
        testBtn.innerHTML = `<span>⏳ Testing...</span>`;
        testBtn.disabled = true;
        testBtn.style.opacity = "0.7";

        try {
            const res = await api.fetchApi("/auto-matcher/validate-config", {
                method: "POST",
                body: JSON.stringify({ civitai_api_key: key }),
                headers: { "Content-Type": "application/json" }
            });
            const result = await res.json();
            if (result.valid) {
                alert("✅ 验证成功: " + result.message);
            } else {
                alert("❌ 验证失败: " + result.message);
            }
        } catch (e) {
            alert("请求出错: " + e.message);
        } finally {
            testBtn.innerHTML = originalHTML;
            testBtn.disabled = false;
            testBtn.style.opacity = "1";
        }
    };
    btnContainer.appendChild(testBtn);

    // Save Button
    const saveBtn = document.createElement("button");
    saveBtn.innerHTML = `
        <span style="font-size:14px; margin-right:6px;">💾</span> 
        <span>Save Settings</span>
    `;
    saveBtn.style.flex = "1";
    saveBtn.style.display = "flex";
    saveBtn.style.alignItems = "center";
    saveBtn.style.justifyContent = "center";
    saveBtn.style.padding = "10px";
    saveBtn.style.background = "linear-gradient(135deg, #7c4dff 0%, #651fff 100%)";
    saveBtn.style.color = "white";
    saveBtn.style.border = "none";
    saveBtn.style.borderRadius = "6px";
    saveBtn.style.cursor = "pointer";
    saveBtn.style.fontWeight = "600";
    saveBtn.style.fontSize = "13px";
    saveBtn.style.boxShadow = "0 4px 12px rgba(101, 31, 255, 0.3)";
    saveBtn.style.transition = "all 0.2s ease";

    saveBtn.onmouseover = () => {
        saveBtn.style.transform = "translateY(-1px)";
        saveBtn.style.boxShadow = "0 6px 16px rgba(101, 31, 255, 0.4)";
    };
    saveBtn.onmouseout = () => {
        saveBtn.style.transform = "translateY(0)";
        saveBtn.style.boxShadow = "0 4px 12px rgba(101, 31, 255, 0.3)";
    };

    saveBtn.onclick = async () => {
        const newKey = input.value.trim();
        try {
            await api.fetchApi("/auto-matcher/save-config", {
                method: "POST",
                body: JSON.stringify({
                    civitai_api_key: newKey
                }),
                headers: { "Content-Type": "application/json" }
            });
            app.ui.dialog.close(); // Close the dialog
            app.ui.dialog.show("✅ 设置已保存！");
        } catch (e) {
            alert("保存失败: " + e.message);
        }
    };
    btnContainer.appendChild(saveBtn);

    app.ui.dialog.show(content);
}

async function runAutoMatch(btn, ignoreCache = false) {
    if (!app.graph || !app.graph._nodes || app.graph._nodes.length === 0) {
        app.ui.dialog.show("⚠️ 当前画布为空，请先加载工作流。");
        return;
    }

    // [v3.1.4] Friendly Reminder
    const lastRun = localStorage.getItem("lk-automatch-last-run");
    const now = Date.now();
    // Remind every 24 hours or if never run
    if (!lastRun || (now - parseInt(lastRun)) > 86400000) {
        app.ui.dialog.show("💡 提示：为获得最佳匹配速度和精度，建议定期点击 🔄 更新本地索引。\nTip: Regularly verify your local index for best results.");
        localStorage.setItem("lk-automatch-last-run", now.toString());
    }

    // Debug log for user transparency - MOVED inside try

    // UI Reset
    const originalHTML = btn.innerHTML;
    btn.innerHTML = `⏳ Scanning...`;
    btn.disabled = true;
    btn.style.cursor = "wait";

    try {
        const missingItems = findMissingModels();
        console.log("[LK Auto Match] Scan finished. Missing items:", missingItems);

        if (missingItems.length === 0) {
            app.ui.dialog.show("✨ 太棒了！未检测到丢失模型。\n(所有模型路径均有效)");
            // Return execution but restore button in finally
            return;
        }

        // 1. 本地匹配
        const matchResponse = await api.fetchApi("/auto-matcher/match", {
            method: "POST",
            body: JSON.stringify({ items: missingItems }),
            headers: { "Content-Type": "application/json" }
        });
        const matchResult = await matchResponse.json();
        const matches = matchResult.matches || [];

        // 2. 在线搜索 (针对本地未匹配的项目)
        const matchedNames = new Set(matches.map(m => m.original));
        const stillMissing = missingItems.filter(item => !matchedNames.has(item.current));

        // Update button text to show progress
        if (stillMissing.length > 0) {
            btn.innerHTML = `🌍 Searching online (${stillMissing.length})...`;
        }

        let downloadResults = [];
        if (stillMissing.length > 0) {
            downloadResults = await searchMissingModels(stillMissing, ignoreCache);
        }

        // 3. 计算最终未找到的项目
        // Items found locally
        const foundLocally = new Set(matches.map(m => m.original));
        // Items found online
        const foundOnline = new Set(downloadResults.map(d => d.original));

        const unmatched = missingItems.filter(item =>
            !foundLocally.has(item.current) && !foundOnline.has(item.current)
        );

        showResultsDialog(matches, downloadResults, unmatched);

    } catch (err) {
        console.error("Auto Match Error:", err);
        app.ui.dialog.show("❌ 执行出错: " + err.message);
    } finally {
        btn.innerHTML = originalHTML;
        btn.disabled = false;
        btn.style.cursor = "pointer";
    }
}

// Helper to search missing models online
async function searchMissingModels(missingItems, ignoreCache = false) {
    if (!missingItems || missingItems.length === 0) return [];

    try {
        const response = await api.fetchApi("/auto-matcher/search", {
            method: "POST",
            body: JSON.stringify({
                items: missingItems,
                ignore_cache: ignoreCache
            }),
            headers: { "Content-Type": "application/json" }
        });

        const result = await response.json();
        return result.downloads || [];
    } catch (e) {
        console.error("Search API failed:", e);
        return [];
    }
}

function showResultsDialog(matches, downloadResults, unmatched = []) {
    if (matches.length === 0 && downloadResults.length === 0 && unmatched.length === 0) {
        app.ui.dialog.show("🤷‍♂️ 无匹配结果\n本地未找到替代文件，在线搜索也未命中。建议手动核对 Civitai/HuggingFace。");
        return;
    }

    // 创建外层容器
    const wrapper = document.createElement("div");
    wrapper.style.cssText = `
        position: relative;
        font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
        min-width: 450px;
        max-height: 80vh;
        background: linear-gradient(145deg, #2a2a2a, #1e1e1e);
        border-radius: 12px;
        box-shadow: 0 10px 40px rgba(0,0,0,0.6);
        border: 1px solid rgba(255,255,255,0.08);
        color: #eee;
        overflow-y: auto;
    `;

    // --- HACK: Hide Default Close Button ---
    const style = document.createElement("style");
    style.innerHTML = `
        .comfy-modal-content > button { display: none !important; } 
    `;
    wrapper.appendChild(style);

    // [v3.0.3] 关闭按钮 - 使用 fixed 定位，完全脱离内容容器
    const xBtn = document.createElement("button");
    xBtn.innerText = "✕";
    xBtn.title = "Close";
    xBtn.id = "lk-modal-close-btn";
    xBtn.style.cssText = `
        position: fixed;
        top: 0;
        right: 0;
        transform: translate(50%, -50%);
        background: #ff4444;
        border: 3px solid #222;
        color: white;
        font-size: 18px;
        font-weight: bold;
        cursor: pointer;
        padding: 0;
        border-radius: 50%;
        width: 36px;
        height: 36px;
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 10001;
        box-shadow: 0 4px 12px rgba(0,0,0,0.5);
        transition: all 0.15s ease;
    `;
    xBtn.onmouseenter = () => {
        xBtn.style.background = "#ff6666";
        xBtn.style.transform = "translate(50%, -50%) scale(1.1)";
    };
    xBtn.onmouseleave = () => {
        xBtn.style.background = "#ff4444";
        xBtn.style.transform = "translate(50%, -50%) scale(1)";
    };
    xBtn.onclick = () => {
        const modal = wrapper.closest(".comfy-modal");
        if (modal) modal.style.display = "none";
        xBtn.remove(); // 移除 fixed 按钮
    };

    // [Fix] Add MutationObserver to ensure button is removed even if modal is closed via background click
    const observer = new MutationObserver(() => {
        if (!wrapper.isConnected || (wrapper.closest(".comfy-modal") && wrapper.closest(".comfy-modal").style.display === "none")) {
            xBtn.remove();
            observer.disconnect();
        }
    });
    // Start observing body for changes that might remove the modal
    observer.observe(document.body, { childList: true, subtree: true, attributes: true });

    // Header 标题 (内嵌在 wrapper 内)
    const totalCount = matches.length + downloadResults.length + unmatched.length;
    const h2 = document.createElement("h2");
    h2.innerText = `Auto Match Results (${totalCount})`;
    h2.style.cssText = `
        margin: 0 0 15px 0;
        padding: 16px 20px 0 20px;
        font-size: 20px;
        font-weight: 600;
        color: white;
    `;
    wrapper.appendChild(h2);

    // 在显示 modal 后定位 close 按钮
    setTimeout(() => {
        const modal = wrapper.closest(".comfy-modal");
        if (modal) {
            const rect = modal.getBoundingClientRect();
            xBtn.style.top = `${rect.top}px`;
            xBtn.style.right = `${window.innerWidth - rect.right}px`;
            document.body.appendChild(xBtn); // 添加到 body 最外层
        }
    }, 50);


    // 可滚动内容区域
    const content = document.createElement("div");
    content.style.cssText = `
        padding: 20px;
        overflow-y: auto;
        flex: 1;
        max-height: calc(80vh - 70px);
    `;


    // Helper to group items by type
    const groupByType = (items) => {
        const groups = {};
        for (const item of items) {
            const type = item.type || "unknown";
            if (!groups[type]) groups[type] = [];
            groups[type].push(item);
        }
        return groups;
    };

    // --- Local Matches Section ---
    if (matches.length > 0) {
        const h3 = document.createElement("h3");
        h3.innerHTML = `✅ 本地匹配 <span style="font-size:12px; font-weight:normal; opacity:0.7">(${matches.length})</span>`;
        h3.style.color = "#81c784";
        h3.style.borderBottom = "1px solid rgba(129, 199, 132, 0.3)";
        h3.style.paddingBottom = "6px";
        h3.style.marginTop = "5px";
        h3.style.fontSize = "15px";
        content.appendChild(h3);

        const groups = groupByType(matches);
        for (const [type, items] of Object.entries(groups)) {
            // Category Header
            const catHeader = document.createElement("div");
            catHeader.innerText = type.toUpperCase().replace("_", " ");
            catHeader.style.fontSize = "11px";
            catHeader.style.color = "#ccc";
            catHeader.style.marginTop = "10px";
            catHeader.style.fontWeight = "700";
            catHeader.style.background = "rgba(255,255,255,0.06)";
            catHeader.style.padding = "4px 8px";
            catHeader.style.borderRadius = "4px";
            catHeader.style.display = "inline-block";
            content.appendChild(catHeader);

            const ul = document.createElement("ul");
            ul.style.paddingLeft = "0";
            ul.style.marginTop = "8px";
            ul.style.listStyle = "none";
            items.forEach((m, idx) => {
                const li = document.createElement("li");
                li.style.marginTop = "6px";
                li.style.background = "rgba(0,0,0,0.2)";
                li.style.padding = "8px 10px";
                li.style.borderRadius = "6px";
                li.style.border = "1px solid rgba(255,255,255,0.03)";
                li.style.display = "flex";
                li.style.alignItems = "center";
                li.style.justifyContent = "space-between";
                li.style.gap = "8px";

                // 左侧：原文 → 匹配结果
                const textDiv = document.createElement("div");
                textDiv.style.flex = "1";
                textDiv.style.minWidth = "0";
                textDiv.innerHTML = `
                    <div style="font-size:12px; color:#aaa; text-decoration:line-through; margin-bottom:2px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${m.original}</div>
                    <div style="color:#a5d6a7; font-weight:600; font-size:13px; display:flex; align-items:center;">
                        <span style="margin-right:6px;">↪</span> ${m.new_value}
                        ${m.match_type === 'Exact' ? '<span style="background:rgba(76,175,80,0.2); color:#81c784; padding:1px 5px; border-radius:3px; font-size:10px; margin-left:6px; border:1px solid rgba(76,175,80,0.3);">-- 完全匹配 ! --</span>' : ''}
                    </div>
                `;

                // 右侧：单个应用按钮
                const applyBtn = document.createElement("button");
                applyBtn.innerHTML = "✓ 应用";
                applyBtn.title = "仅应用此条修复到对应节点";
                applyBtn.dataset.idx = idx;
                applyBtn.style.cssText = `
                    flex-shrink: 0;
                    padding: 4px 10px;
                    background: linear-gradient(135deg, #43a047 0%, #388e3c 100%);
                    color: white;
                    border: none;
                    border-radius: 4px;
                    cursor: pointer;
                    font-weight: 600;
                    font-size: 11px;
                    box-shadow: 0 2px 4px rgba(0,0,0,0.2);
                    transition: transform 0.1s, box-shadow 0.2s;
                    white-space: nowrap;
                `;
                applyBtn.onmousedown = () => applyBtn.style.transform = "scale(0.95)";
                applyBtn.onmouseup = () => applyBtn.style.transform = "scale(1)";
                applyBtn.onclick = () => {
                    applyFixes([m]);
                    applyBtn.innerHTML = "✅ 已应用";
                    applyBtn.disabled = true;
                    applyBtn.style.background = "#444";
                    applyBtn.style.color = "#aaa";
                    applyBtn.style.cursor = "default";
                    applyBtn.style.boxShadow = "none";
                };

                li.appendChild(textDiv);
                li.appendChild(applyBtn);
                ul.appendChild(li);
            });
            content.appendChild(ul);
        }
    }

    // --- Online Results Section ---
    if (downloadResults.length > 0) {
        const h3 = document.createElement("h3");
        h3.innerHTML = `🌐 在线资源 <span style="font-size:12px; font-weight:normal; opacity:0.7">(${downloadResults.length})</span>`;
        h3.style.color = "#64b5f6";
        h3.style.borderBottom = "1px solid rgba(100, 181, 246, 0.3)";
        h3.style.paddingBottom = "6px";
        h3.style.marginTop = "25px";
        h3.style.fontSize = "15px";
        content.appendChild(h3);

        const groups = groupByType(downloadResults);
        for (const [type, items] of Object.entries(groups)) {
            // Category Header
            const catHeader = document.createElement("div");
            catHeader.innerText = type.toUpperCase().replace("_", " ");
            catHeader.style.fontSize = "11px";
            catHeader.style.color = "#ccc";
            catHeader.style.marginTop = "10px";
            catHeader.style.fontWeight = "700";
            catHeader.style.background = "rgba(255,255,255,0.06)";
            catHeader.style.padding = "4px 8px";
            catHeader.style.borderRadius = "4px";
            catHeader.style.display = "inline-block";
            content.appendChild(catHeader);

            const ul = document.createElement("ul");
            ul.style.paddingLeft = "0";
            ul.style.marginTop = "8px";
            ul.style.listStyle = "none";
            items.forEach(d => {
                const li = document.createElement("li");
                li.style.marginTop = "6px";
                li.style.padding = "8px 10px";
                li.style.borderRadius = "6px";
                if (d.result.source === "Local Disk (Unindexed)") {
                    // [v3.0.3] 本地未索引文件显示
                    li.style.border = "1px solid rgba(0, 188, 212, 0.3)";
                    li.style.background = "rgba(0, 188, 212, 0.1)";
                    li.innerHTML = `
                        <div style="font-weight:600; color:#4dd0e1; font-size:14px; margin-bottom:4px;">${d.original}</div>
                        <div style="font-size:12px; color:#b2ebf2; margin-bottom:8px;">${d.result.name} - ${d.result.description}</div>
                        <div style="font-size:11px; color:#aaa; margin-bottom:8px;">Path: ${d.result.local_path}</div>
                        <div style="display:flex; align-items:center; gap:8px;">
                            <span style="font-size:12px; font-weight:bold; color:#4dd0e1;">✅ 已存在本地 / Exists Locally</span>
                            <span style="font-size:11px; color:#aaa;">(请点击右上角刷新索引 / Please Refresh Index)</span>
                        </div>
                    `;
                } else {
                    // 常规网络搜索结果
                    li.style.background = "rgba(0,0,0,0.2)";
                    li.style.border = "1px solid rgba(255,255,255,0.03)";
                    li.innerHTML = `
                        <div style="font-weight:600; color:#ffcc80; font-size:14px; margin-bottom:4px;">${d.original}</div>
                        <div style="margin-bottom:8px;">
                            <span style="background:rgba(255,167,38,0.2); color:#ffcc80; padding:2px 6px; border-radius:4px; font-size:11px;">${d.result.source}</span>
                            ${d.result.score === 1.0 ? '<span style="background:rgba(76,175,80,0.2); color:#81c784; padding:2px 6px; border-radius:4px; font-size:11px; margin-left:4px;">全字段精确匹配</span>' : ''}
                        </div>
                        <div style="font-size:12px; color:#aaa; margin-bottom:8px;">${d.result.name}</div>
                        <div style="display:flex; align-items:center; gap:8px;">
                            <a href="${d.result.url}" target="_blank" style="
                                background: #2196f3;
                                color: white;
                                padding: 6px 12px;
                                text-decoration: none;
                                border-radius: 4px;
                                font-weight: 600;
                                font-size: 12px;
                                display: flex;
                                align-items: center;
                                gap: 6px;
                                transition: all 0.2s;
                                border: none;
                                box-shadow: 0 2px 4px rgba(0,0,0,0.2);
                            " onmouseover="this.style.background='#1e88e5';this.style.transform='translateY(-1px)'" onmouseout="this.style.background='#2196f3';this.style.transform='translateY(0)'">⬇️ 下载/Download (${(d.result.source || 'Online').split(' ')[0]})</a>
                            
                            ${d.result.pageUrl ? `
                            <a href="${d.result.pageUrl}" target="_blank" style="
                                background: rgba(255, 255, 255, 0.1);
                                color: #ccc;
                                padding: 5px 10px;
                                text-decoration: none;
                                border-radius: 4px;
                                border: 1px solid rgba(255, 255, 255, 0.15);
                                display: flex;
                                align-items: center;
                                gap: 4px;
                                font-size: 12px;
                                transition: all 0.2s;
                            " onmouseover="this.style.color='white';this.style.borderColor='#999';this.style.background='rgba(255,255,255,0.2)'" onmouseout="this.style.color='#ccc';this.style.borderColor='rgba(255, 255, 255, 0.15)';this.style.background='rgba(255, 255, 255, 0.1)'">🌍 主页/Page</a>
                            ` : ''}
                        </div>
                    `;
                }

                ul.appendChild(li);
            });
            content.appendChild(ul);
        }
    }

    // --- Unmatched Section (New) ---
    if (unmatched.length > 0) {
        const h3 = document.createElement("h3");
        h3.innerHTML = `❌ 未找到 <span style="font-size:12px; font-weight:normal; opacity:0.7">(${unmatched.length})</span>`;
        h3.style.color = "#ef5350";
        h3.style.borderBottom = "1px solid rgba(239, 83, 80, 0.3)";
        h3.style.paddingBottom = "6px";
        h3.style.marginTop = "25px";
        h3.style.fontSize = "15px";
        h3.style.display = "flex";
        h3.style.alignItems = "center";
        h3.style.justifyContent = "space-between";

        const copyBtn = document.createElement("button");
        copyBtn.innerText = "📋 复制列表";
        copyBtn.style.fontSize = "12px";
        copyBtn.style.background = "rgba(239, 83, 80, 0.2)";
        copyBtn.style.border = "1px solid rgba(239, 83, 80, 0.3)";
        copyBtn.style.color = "#ffcdd2";
        copyBtn.style.borderRadius = "4px";
        copyBtn.style.cursor = "pointer";
        copyBtn.onclick = () => {
            const text = unmatched.map(u => `${u.widget_name}: ${u.current}`).join("\n");
            navigator.clipboard.writeText(text);
            copyBtn.innerText = "✅ 已复制";
            setTimeout(() => copyBtn.innerText = "📋 复制列表", 2000);
        };
        h3.appendChild(copyBtn);

        content.appendChild(h3);

        const groups = groupByType(unmatched);
        for (const [type, items] of Object.entries(groups)) {
            // Category Header
            const catHeader = document.createElement("div");
            catHeader.innerText = type.toUpperCase().replace("_", " ");
            catHeader.style.fontSize = "11px";
            catHeader.style.color = "#ccc";
            catHeader.style.marginTop = "10px";
            catHeader.style.fontWeight = "700";
            catHeader.style.background = "rgba(255,255,255,0.06)";
            catHeader.style.padding = "4px 8px";
            catHeader.style.borderRadius = "4px";
            catHeader.style.display = "inline-block";
            content.appendChild(catHeader);

            const ul = document.createElement("ul");
            ul.style.paddingLeft = "0";
            ul.style.marginTop = "8px";
            ul.style.listStyle = "none";
            items.forEach(u => {
                const li = document.createElement("li");
                li.style.marginTop = "6px";
                li.style.background = "rgba(255, 0, 0, 0.1)"; // Slight red tint
                li.style.padding = "8px 10px";
                li.style.borderRadius = "6px";
                li.style.border = "1px solid rgba(239, 83, 80, 0.15)";
                li.innerHTML = `
                     <div style="font-weight:600; color:#ffcdd2; font-size:13px; word-break:break-all;">${u.current}</div>
                     <div style="font-size:11px; color:#aaa; margin-top:4px;">⚠️ 搜遍全网也没找到，请检查文件名拼写。</div>
                 `;
                ul.appendChild(li);
            });
            content.appendChild(ul);
        }
    }

    // --- Action Buttons ---
    const actionsBar = document.createElement("div");
    actionsBar.style.display = "flex";
    actionsBar.style.gap = "12px";
    actionsBar.style.marginTop = "25px";
    actionsBar.style.borderTop = "1px solid rgba(255,255,255,0.1)";
    actionsBar.style.paddingTop = "15px";

    if (matches.length > 0) {
        const confirmBtn = document.createElement("button");
        confirmBtn.innerHTML = "🚀 应用所有本地修复";
        confirmBtn.style.cssText = `
                flex: 2;
                padding: 12px;
                background: linear-gradient(135deg, #43a047 0%, #2e7d32 100%);
                color: white;
                border: none;
                border-radius: 6px;
                cursor: pointer;
                font-weight: 600;
                font-size: 14px;
                box-shadow: 0 4px 6px rgba(0, 0, 0, 0.2);
                transition: transform 0.1s, box-shadow 0.2s;
                `;
        confirmBtn.onmousedown = () => confirmBtn.style.transform = "scale(0.98)";
        confirmBtn.onmouseup = () => confirmBtn.style.transform = "scale(1)";

        confirmBtn.onclick = () => {
            applyFixes(matches);
            confirmBtn.innerHTML = "✅ 已应用 / Fixed";
            confirmBtn.disabled = true;
            confirmBtn.style.background = "#444";
            confirmBtn.style.color = "#aaa";
            confirmBtn.style.cursor = "default";
            confirmBtn.style.boxShadow = "none";
        };
        actionsBar.appendChild(confirmBtn);
    }

    // 再次网络筛选按钮
    const retryBtn = document.createElement("button");
    retryBtn.innerHTML = "🔄 再次网络筛选";
    retryBtn.title = "强制忽略缓存，重新搜索在线资源";
    retryBtn.style.cssText = `
                flex: 1;
                padding: 12px;
                background: linear-gradient(135deg, #2196f3 0%, #1976d2 100%);
                color: white;
                border: none;
                border-radius: 6px;
                cursor: pointer;
                font-weight: 600;
                font-size: 14px;
                box-shadow: 0 4px 6px rgba(0, 0, 0, 0.2);
                white-space: nowrap;
                transition: transform 0.1s, box-shadow 0.2s;
                `;
    retryBtn.onmousedown = () => retryBtn.style.transform = "scale(0.98)";
    retryBtn.onmouseup = () => retryBtn.style.transform = "scale(1)";

    retryBtn.onclick = async () => {
        const modal = wrapper.closest(".comfy-modal");
        if (modal) modal.style.display = "none";
        const autoMatchBtn = document.getElementById("lk-auto-match-btn");
        if (autoMatchBtn) {
            await runAutoMatch(autoMatchBtn, true);
        }
    };
    actionsBar.appendChild(retryBtn);

    content.appendChild(actionsBar);

    // 将 content 添加到 wrapper 中
    wrapper.appendChild(content);

    app.ui.dialog.show(wrapper);
}

function findMissingModels() {
    const missing = [];
    const graph = app.graph;

    if (!graph || !graph._nodes) return [];

    for (const node of graph._nodes) {
        if (!node.widgets) continue;

        for (const widget of node.widgets) {
            // FIX: Removed strict type check. 
            // Instead, check if the widget has an options object with a values array.
            // This covers "COMBO", "customtext", and many custom node widgets.
            if (widget.options && Array.isArray(widget.options.values)) {
                const value = widget.value;
                const options = widget.options.values;

                // Condition: Value exists AND Options array exists AND Value is NOT in Options
                if (value && options.length >= 0 && !options.includes(value)) {

                    // FIX: Use ALLOWLIST (Robust) instead of Blocklist
                    // Only process files that are actually models.
                    const strVal = String(value).toLowerCase(); // Fix: Define strVal
                    const validModelExts = [
                        ".safetensors", ".ckpt", ".pt", ".pth", ".bin",
                        ".gguf", ".onnx", ".pkl", ".sft"
                    ];

                    // Check if current value ends with a valid extension
                    const isValidModel = validModelExts.some(ext => strVal.endsWith(ext));

                    // If it DOES NOT have a valid model extension, ignore it.
                    if (!isValidModel) {
                        continue;
                    }

                    if (widget.name === "image" || widget.name === "upload") {
                        continue;
                    }

                    console.log("[LK Auto Match] Found missing:", {
                        node: node.title,
                        widget: widget.name,
                        missing_value: value,
                        available_options: options.length
                    });

                    // Infer model type
                    let type = "checkpoints"; // Default
                    const nameLower = widget.name.toLowerCase();

                    if (nameLower.includes("ckpt")) type = "checkpoints";
                    else if (nameLower.includes("vae")) type = "vae";
                    else if (nameLower.includes("lora")) type = "loras";
                    else if (nameLower.includes("control")) type = "controlnet";
                    else if (nameLower.includes("unet")) type = "unet";
                    else if (nameLower.includes("clip")) type = "clip";
                    else if (nameLower.includes("upscale")) type = "upscale_models";
                    else if (nameLower.includes("style")) type = "style_models";

                    missing.push({
                        id: node.id,
                        node_type: node.type,
                        widget_name: widget.name,
                        current: value,
                        type: type
                    });
                }
            }
        }
    }
    return missing;
}

/**
 * 规范化模型路径以便比对 combo 选项与后端返回的新值。
 * 后端 os.path.normpath 与 ComfyUI 选项在 Windows 上通常都用反斜杠，
 * 但部分自定义节点会写入正斜杠，统一后再比较可避免重复插入选项。
 * @param {*} value 原始值
 * @returns {string} 规范化后的小写路径
 */
function normalizeModelOption(value) {
    return String(value).replace(/\\/g, "/").toLowerCase();
}

/**
 * 把匹配结果写回节点，并立即清除 ComfyUI 的 missing-model 红框。
 *
 * 根因：ComfyUI 前端的缺失模型扫描以
 * `widget.options.values.includes(widget.value)` 判定模型是否缺失，
 * 并把结果缓存进 missingModelStore（渲染层据此给 combo 控件画红框）。
 * 旧实现只改 `widget.value`，既没把新值登记进 options.values，
 * 也没让前端重扫，所以红框要等刷新页面重建选项后才消失。
 *
 * @param {Array<Object>} matches 后端返回的匹配结果
 */
function applyFixes(matches) {
    const graph = app.graph;
    let appliedCount = 0;

    for (const match of matches) {
        const node = graph.getNodeById(match.id);
        if (!node || !node.widgets) continue;

        const widget = node.widgets.find(w => w.name === match.widget_name);
        if (!widget) continue;

        const newValue = match.new_value;
        let finalValue = newValue;

        // 1) 把新值登记进 combo 选项列表：使后续扫描判定 isMissing=false，
        //    同时避免工作流重新配置时把该值重置为 options[0]。
        const values = widget.options && widget.options.values;
        if (Array.isArray(values)) {
            const normalized = normalizeModelOption(newValue);
            const existing = values.find(v => normalizeModelOption(v) === normalized);
            if (existing !== undefined) {
                // 选项里已有同路径（仅分隔符/大小写不同）的项，直接复用，
                // 保证 options.includes(widget.value) 为 true。
                finalValue = existing;
            } else {
                values.push(newValue);
            }
        }

        // 2) 写回节点值并触发节点自身回调（与 ComfyUI 官方 setWidgetValue 一致）。
        //    回调异常不能阻断后续的红框清除，否则修复会失效。
        widget.value = finalValue;
        if (widget.callback) {
            try {
                widget.callback(finalValue);
            } catch (e) {
                console.warn("[LK Auto Match] 节点回调执行失败:", e);
            }
        }
        appliedCount++;
    }

    graph.setDirtyCanvas(true, true);

    // 3) 通知 ComfyUI 重扫缺失模型状态，立即撤掉红框，无需刷新网页。
    //    reloadDefs:false 避免重新拉取 /object_info 覆盖刚补入的选项；
    //    silent:true 避免弹出无谓提示。
    if (appliedCount > 0 && typeof app.refreshMissingModels === "function") {
        try {
            const refreshPromise = app.refreshMissingModels({ silent: true, reloadDefs: false });
            if (refreshPromise && typeof refreshPromise.catch === "function") {
                refreshPromise.catch(e =>
                    console.warn("[LK Auto Match] 刷新缺失模型状态失败:", e)
                );
            }
        } catch (e) {
            console.warn("[LK Auto Match] 刷新缺失模型状态失败:", e);
        }
    }
}
