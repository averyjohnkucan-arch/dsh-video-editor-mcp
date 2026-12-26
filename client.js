window.__ModuleLoader__.load({
  id: 'dsh-video-editor-mcp',
  factory(require) {
    const React = require('react');
    const {createElement: h, useEffect, useRef, useState, useSyncExternalStore} = React;

    const namespace = 'dsh-video-editor-mcp';
    const endpoint = 'api/dsh-video-editor-mcp/settings';

    const dictionaries = {
      en: {
        title: 'Video Editor MCP',
        intro: 'Zero-bloat Skill Bridge and optional on-demand MCP integration for AISEO-VirtualabDigital/mcp-video-editor (59 tools across CapCut, OpenCut, Blender VSE, Remotion, and FFmpeg).',
        statusTitle: 'Upstream & Local Binaries',
        upstreamBuilt: 'Built & Ready',
        upstreamMissing: 'Not Installed',
        upstreamLabel: 'Upstream Build',
        blenderLabel: 'Detected Blender',
        ffmpegLabel: 'Detected FFmpeg',
        ffprobeLabel: 'Detected FFprobe',
        notFound: 'Not detected',
        settingsTitle: 'Configuration',
        exposureMode: 'Exposure Mode',
        modeSkillBridge: 'Skill Bridge (default — 0 eager tool schemas)',
        modeMcpOnDemand: 'Native MCP On-Demand (via mcpManager)',
        blenderBin: 'Blender Binary Override (MCP_VIDEO_BLENDER_BIN)',
        blenderHost: 'Blender Host (BLENDER_HOST)',
        blenderPort: 'Blender Port (BLENDER_PORT)',
        defaultDryRun: 'Default dryRun: true safety guidance in skill',
        save: 'Save Settings',
        setup: 'Auto-Install / Build Upstream',
        probe: 'Probe 59 MCP Tools',
        refresh: 'Refresh',
        loading: 'Loading status…',
        saving: 'Saving settings…',
        installing: 'Cloning & building upstream mcp-video-editor (may take 1–2 min)…',
        probing: 'Probing MCP stdio server…',
        saved: 'Settings saved.',
        installed: 'Upstream built successfully.',
        probed: 'Probe succeeded: discovered {count} MCP tools.',
        loadError: 'Could not load Video Editor MCP settings.',
        actionError: 'Operation failed: {message}',
      },
      zh: {
        title: 'Video Editor MCP',
        intro: '面向 AISEO-VirtualabDigital/mcp-video-editor 的零膨胀技能桥接与可选按需 MCP 集成（涵盖 CapCut、OpenCut、Blender VSE、Remotion 与 FFmpeg 共 59 个工具）。',
        statusTitle: '上游构建与本地二进制',
        upstreamBuilt: '已构建就绪',
        upstreamMissing: '未安装',
        upstreamLabel: '上游构建',
        blenderLabel: '检测到的 Blender',
        ffmpegLabel: '检测到的 FFmpeg',
        ffprobeLabel: '检测到的 FFprobe',
        notFound: '未检测到',
        settingsTitle: '配置',
        exposureMode: '暴露模式',
        modeSkillBridge: '技能桥接（默认 — 零前置工具 Schema 开销）',
        modeMcpOnDemand: '原生按需 MCP（通过 mcpManager）',
        blenderBin: 'Blender 路径覆盖（MCP_VIDEO_BLENDER_BIN）',
        blenderHost: 'Blender 主机（BLENDER_HOST）',
        blenderPort: 'Blender 端口（BLENDER_PORT）',
        defaultDryRun: '在技能说明中默认开启 dryRun: true 安全模式',
        save: '保存设置',
        setup: '自动安装 / 构建上游',
        probe: '探测 59 个 MCP 工具',
        refresh: '刷新',
        loading: '正在加载状态…',
        saving: '正在保存设置…',
        installing: '正在克隆并构建上游 mcp-video-editor（可能需要 1–2 分钟）…',
        probing: '正在探测 MCP stdio 服务…',
        saved: '设置已保存。',
        installed: '上游构建完成。',
        probed: '探测成功：发现 {count} 个 MCP 工具。',
        loadError: '无法加载 Video Editor MCP 设置。',
        actionError: '操作失败：{message}',
      },
    };

    const css = `
.dvem {width:100%; min-width:0; color:var(--dsw-alias-label-primary); font:inherit; font-size:14px}
.dvem * {box-sizing:border-box}
.dvem h2 {font-size:18px; line-height:1.3; margin:0 0 6px}
.dvem h3 {font-size:15px; line-height:1.3; margin:18px 0 8px}
.dvem p {margin:0; line-height:1.45}
.dvem-intro,.dvem-muted,.dvem-status {color:var(--dsw-alias-label-secondary)}
.dvem-card {border:1px solid var(--dsw-alias-border-l1); border-radius:8px; padding:12px 14px; margin:12px 0; background:var(--dsw-alias-bg-base)}
.dvem-kv {display:grid; grid-template-columns:160px minmax(0,1fr); gap:6px 12px; font-size:13px}
.dvem-k {color:var(--dsw-alias-label-secondary)}
.dvem-v {overflow-wrap:anywhere; font-family:ui-monospace,SFMono-Regular,Menlo,monospace; font-size:12px}
.dvem-badge-ok {color:var(--dsw-alias-state-success-primary,#16a34a); font-weight:600}
.dvem-badge-warn {color:var(--dsw-alias-state-warning-primary,#d97706); font-weight:600}
.dvem-field {display:flex; flex-direction:column; gap:4px; margin:10px 0}
.dvem-field label {font-size:13px; font-weight:500}
.dvem-check {display:flex; align-items:center; gap:8px; margin:12px 0; font-size:13px}
.dvem-row {display:grid; grid-template-columns:minmax(0,1fr) 120px; gap:10px}
.dvem button,.dvem input[type="text"],.dvem input[type="number"],.dvem select {font:inherit; color:inherit; background:var(--dsw-alias-bg-base); border:1px solid var(--dsw-alias-border-l1); border-radius:6px; padding:6px 9px; min-height:32px}
.dvem button {cursor:pointer}
.dvem button.dvem-primary {background:var(--dsw-alias-state-business-primary); color:#fff; border-color:transparent}
.dvem :disabled {opacity:.65; cursor:default}
.dvem :is(button,input,select):focus-visible {outline:2px solid var(--dsw-alias-state-business-primary); outline-offset:2px}
.dvem-actions {display:flex; flex-wrap:wrap; gap:8px; margin:14px 0 8px}
.dvem-status {font-size:12px; margin:8px 0!important}
.dvem-error {color:var(--dsw-alias-state-error-primary); font-size:13px; margin:8px 0!important}
.dvem-tools {margin:8px 0 0; padding:8px 10px; max-height:180px; overflow:auto; border:1px solid var(--dsw-alias-border-l1); border-radius:6px; font-family:ui-monospace,SFMono-Regular,Menlo,monospace; font-size:12px; line-height:1.5}
@media(max-width:600px) {.dvem-kv,.dvem-row {grid-template-columns:1fr}}
`;

    async function apiRequest(signal, payload) {
      const options = {credentials: 'same-origin', signal};
      if (payload) {
        Object.assign(options, {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify(payload),
        });
      }
      const res = await fetch(endpoint, options);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      return data;
    }

    function Page({locale, t}) {
      useSyncExternalStore(listener => locale.subscribe(listener), () => locale.getSnapshot());
      const [status, setStatus] = useState(null);
      const [form, setForm] = useState({
        exposureMode: 'skill-bridge',
        blenderBin: '',
        blenderHost: '127.0.0.1',
        blenderPort: 9876,
        defaultDryRun: true,
      });
      const [busy, setBusy] = useState('');
      const [message, setMessage] = useState('');
      const [error, setError] = useState('');
      const [probeResult, setProbeResult] = useState(null);
      const pending = useRef(null);

      function applyPayload(data) {
        if (data.status) setStatus(data.status);
        if (data.settings) {
          setForm({
            exposureMode: data.settings.exposureMode || 'skill-bridge',
            blenderBin: data.settings.blenderBin || '',
            blenderHost: data.settings.blenderHost || '127.0.0.1',
            blenderPort: data.settings.blenderPort ?? 9876,
            defaultDryRun: data.settings.defaultDryRun !== false,
          });
        }
      }

      async function runAction(kind, payload, timeoutMs = 30000) {
        if (pending.current) return;
        const controller = new AbortController();
        pending.current = controller;
        setBusy(kind);
        setError('');
        setMessage('');
        try {
          const data = await apiRequest(
            AbortSignal.any([controller.signal, AbortSignal.timeout(timeoutMs)]),
            payload,
          );
          if (controller.signal.aborted) return;
          applyPayload(data);
          if (kind === 'saving') setMessage(t('saved'));
          else if (kind === 'installing') setMessage(t('installed'));
          else if (kind === 'probing') {
            setProbeResult(data);
            setMessage(t('probed', {count: data.toolCount ?? 0}));
          }
        } catch (err) {
          if (!controller.signal.aborted) {
            setError(kind === 'loading' ? t('loadError') : t('actionError', {message: err?.message || String(err)}));
          }
        } finally {
          if (pending.current === controller) {
            pending.current = null;
            setBusy('');
          }
        }
      }

      useEffect(() => {
        runAction('loading');
        return () => {
          pending.current?.abort();
          pending.current = null;
        };
      }, []);

      const disabled = Boolean(busy);

      return h('section', {className: 'dvem'},
        h('style', null, css),
        h('h2', null, t('title')),
        h('p', {className: 'dvem-intro'}, t('intro')),

        h('h3', null, t('statusTitle')),
        h('div', {className: 'dvem-card'},
          h('div', {className: 'dvem-kv'},
            h('span', {className: 'dvem-k'}, t('upstreamLabel')),
            h('span', {className: status?.built ? 'dvem-badge-ok' : 'dvem-badge-warn'},
              status ? (status.built ? `${t('upstreamBuilt')} (${status.distEntry})` : t('upstreamMissing')) : '…'),
            h('span', {className: 'dvem-k'}, t('blenderLabel')),
            h('span', {className: 'dvem-v'}, status?.blenderBin || t('notFound')),
            h('span', {className: 'dvem-k'}, t('ffmpegLabel')),
            h('span', {className: 'dvem-v'}, status?.ffmpegBin || t('notFound')),
            h('span', {className: 'dvem-k'}, t('ffprobeLabel')),
            h('span', {className: 'dvem-v'}, status?.ffprobeBin || t('notFound')),
          ),
        ),

        h('h3', null, t('settingsTitle')),
        h('div', {className: 'dvem-card'},
          h('div', {className: 'dvem-field'},
            h('label', {htmlFor: 'dvem-mode'}, t('exposureMode')),
            h('select', {
              id: 'dvem-mode',
              disabled,
              value: form.exposureMode,
              onChange: e => setForm(prev => ({...prev, exposureMode: e.target.value})),
            },
              h('option', {value: 'skill-bridge'}, t('modeSkillBridge')),
              h('option', {value: 'mcp-on-demand'}, t('modeMcpOnDemand')),
            ),
          ),

          h('div', {className: 'dvem-field'},
            h('label', {htmlFor: 'dvem-blender-bin'}, t('blenderBin')),
            h('input', {
              id: 'dvem-blender-bin',
              type: 'text',
              disabled,
              placeholder: status?.blenderBin || '/usr/bin/blender',
              value: form.blenderBin,
              onChange: e => setForm(prev => ({...prev, blenderBin: e.target.value})),
            }),
          ),

          h('div', {className: 'dvem-row'},
            h('div', {className: 'dvem-field'},
              h('label', {htmlFor: 'dvem-blender-host'}, t('blenderHost')),
              h('input', {
                id: 'dvem-blender-host',
                type: 'text',
                disabled,
                value: form.blenderHost,
                onChange: e => setForm(prev => ({...prev, blenderHost: e.target.value})),
              }),
            ),
            h('div', {className: 'dvem-field'},
              h('label', {htmlFor: 'dvem-blender-port'}, t('blenderPort')),
              h('input', {
                id: 'dvem-blender-port',
                type: 'number',
                min: 1,
                max: 65535,
                disabled,
                value: form.blenderPort,
                onChange: e => setForm(prev => ({...prev, blenderPort: Number(e.target.value) || 9876})),
              }),
            ),
          ),

          h('label', {className: 'dvem-check'},
            h('input', {
              type: 'checkbox',
              disabled,
              checked: form.defaultDryRun,
              onChange: e => setForm(prev => ({...prev, defaultDryRun: e.target.checked})),
            }),
            t('defaultDryRun'),
          ),

          h('div', {className: 'dvem-actions'},
            h('button', {
              type: 'button',
              className: 'dvem-primary',
              disabled,
              onClick: () => runAction('saving', {action: 'save', settings: form}),
            }, t('save')),
            h('button', {
              type: 'button',
              disabled,
              onClick: () => runAction('installing', {action: 'setup'}, 300000),
            }, t('setup')),
            h('button', {
              type: 'button',
              disabled,
              onClick: () => runAction('probing', {action: 'probe'}, 60000),
            }, t('probe')),
            h('button', {
              type: 'button',
              disabled,
              onClick: () => runAction('loading'),
            }, t('refresh')),
          ),
        ),

        (busy || message) && h('p', {className: 'dvem-status', role: 'status'}, busy ? t(busy) : message),
        error && h('p', {className: 'dvem-error', role: 'alert'}, error),

        probeResult?.tools?.length > 0 && h('div', {className: 'dvem-tools'},
          probeResult.tools.map(tool => tool.name).join(', '),
        ),
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(namespace, dictionaries));
        const t = ctx.locale.bind(namespace);
        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'dsh-video-editor-mcp',
          order: 73,
          label: () => t('title'),
        }, () => h(Page, {locale: ctx.locale, t})));
      },
    };
  },
});
