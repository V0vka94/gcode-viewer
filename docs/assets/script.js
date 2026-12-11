(function() {
    'use strict';

    // ==========================================
    // 🎨 ОБЪЕКТ ТЕМ
    // ==========================================
    const THEMES = {
        'grey-brown': {
            name: 'Серо-коричневая',
            bg: '#2b2826',
            panelBg: '#383431',
            text: '#e8e3dc',
            textMuted: '#a39e98',
            accent: '#b08d6a',
            accentHover: '#c9a684',
            border: '#4a4542',
            inputBg: '#24211f',
            canvasBg: '#1f1d1c',
            g0: '#ffb347',
            g1: '#8bc34a',
            g2g3: '#42a5f5',
            danger: '#cf6679'
        },
        'dark': {
            name: 'Темная (Классика)',
            bg: '#1e1e1e',
            panelBg: '#252526',
            text: '#d4d4d4',
            textMuted: '#858585',
            accent: '#007acc',
            accentHover: '#1e90ff',
            border: '#3e3e42',
            inputBg: '#1e1e1e',
            canvasBg: '#121212',
            g0: '#ffb347',
            g1: '#7cb342',
            g2g3: '#42a5f5',
            danger: '#f44336'
        },
        'light': {
            name: 'Светлая',
            bg: '#f3f3f3',
            panelBg: '#ffffff',
            text: '#333333',
            textMuted: '#666666',
            accent: '#0066cc',
            accentHover: '#0052a3',
            border: '#cccccc',
            inputBg: '#ffffff',
            canvasBg: '#fafafa',
            g0: '#d9822b',
            g1: '#558b2f',
            g2g3: '#1976d2',
            danger: '#d32f2f'
        }
    };

    // ==========================================
    // СОСТОЯНИЕ ПРИЛОЖЕНИЯ
    // ==========================================
    let paths = [];
    let zoom = 1;
    let offsetX = 0;
    let offsetY = 0;
    let isDragging = false;
    let lastX = 0;
    let lastY = 0;
    let touchStartDistance = 0;
    let touchStartZoom = 1;
    let isMobile = window.innerWidth <= 768;
    let panelVisible = !isMobile;
    
    // Воспроизведение
    let currentStep = 0;
    let isPlaying = false;
    let playInterval = null;
    let playSpeed = 1.0;

    // Номера строк
    let showLineNumbers = true;

    // ==========================================
    // ЭЛЕМЕНТЫ DOM
    // ==========================================
    const canvas = document.getElementById('gcode-canvas');
    const ctx = canvas.getContext('2d');
    const container = document.getElementById('canvas-container');
    const dropzone = document.getElementById('dropzone');
    const editor = document.getElementById('gcode-editor');
    const controlPanel = document.getElementById('control-panel');
    const viewPanel = document.getElementById('view-panel');
    const mobileToggle = document.getElementById('mobile-toggle');
    const themeSelect = document.getElementById('theme-select');
    const fileInput = document.getElementById('file-input');
    const lineNumbersDiv = document.getElementById('line-numbers');
    const lineNumbersToggle = document.getElementById('line-numbers-toggle');

    // ==========================================
    // ТЕМА
    // ==========================================
    function applyTheme(themeName) {
        const theme = THEMES[themeName];
        if (!theme) return;
        
        const root = document.documentElement;
        root.style.setProperty('--bg', theme.bg);
        root.style.setProperty('--panel-bg', theme.panelBg);
        root.style.setProperty('--text', theme.text);
        root.style.setProperty('--text-muted', theme.textMuted);
        root.style.setProperty('--accent', theme.accent);
        root.style.setProperty('--accent-hover', theme.accentHover);
        root.style.setProperty('--border', theme.border);
        root.style.setProperty('--input-bg', theme.inputBg);
        root.style.setProperty('--canvas-bg', theme.canvasBg);
        root.style.setProperty('--g0', theme.g0);
        root.style.setProperty('--g1', theme.g1);
        root.style.setProperty('--g2g3', theme.g2g3);
        root.style.setProperty('--danger', theme.danger);

        localStorage.setItem('gcode-viewer-theme', themeName);
        drawCanvas();
    }

    function getCurrentTheme() {
        return THEMES[themeSelect.value] || THEMES['grey-brown'];
    }

    // Инициализация тем
    Object.keys(THEMES).forEach(function(key) {
        const opt = document.createElement('option');
        opt.value = key;
        opt.textContent = THEMES[key].name;
        themeSelect.appendChild(opt);
    });

    const savedTheme = localStorage.getItem('gcode-viewer-theme') || 'grey-brown';
    themeSelect.value = savedTheme;
    applyTheme(savedTheme);

    themeSelect.addEventListener('change', function(e) {
        applyTheme(e.target.value);
    });

    // ==========================================
    // НОМЕРА СТРОК
    // ==========================================
    function updateLineNumbers() {
        const lines = editor.value.split('\n');
        const lineCount = lines.length;
        
        let html = '';
        for (let i = 1; i <= lineCount; i++) {
            html += '<div>' + i + '</div>';
        }
        
        lineNumbersDiv.innerHTML = html;
    }

    function syncScroll() {
        lineNumbersDiv.scrollTop = editor.scrollTop;
    }

    lineNumbersToggle.addEventListener('change', function(e) {
        showLineNumbers = e.target.checked;
        if (showLineNumbers) {
            lineNumbersDiv.classList.remove('hidden');
        } else {
            lineNumbersDiv.classList.add('hidden');
        }
    });

    editor.addEventListener('scroll', syncScroll);
    editor.addEventListener('input', function() {
        updateLineNumbers();
        parseGCode(editor.value);
        drawCanvas();
        if (paths.length > 0) {
            dropzone.classList.add('hidden');
        }
    });

    // ==========================================
    // CANVAS
    // ==========================================
    function resizeCanvas() {
        canvas.width = container.clientWidth;
        canvas.height = container.clientHeight;
        drawCanvas();
    }

    function drawCanvas() {
        const theme = getCurrentTheme();
        
        // Очистка
        ctx.fillStyle = theme.canvasBg;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Сетка
        ctx.strokeStyle = theme.border;
        ctx.lineWidth = 0.5;
        ctx.globalAlpha = 0.3;
        const gridSize = 50 * zoom;
        
        for (let x = offsetX % gridSize; x < canvas.width; x += gridSize) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, canvas.height);
            ctx.stroke();
        }
        
        for (let y = offsetY % gridSize; y < canvas.height; y += gridSize) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(canvas.width, y);
            ctx.stroke();
        }
        ctx.globalAlpha = 1.0;

        // Оси
        ctx.strokeStyle = theme.textMuted;
        ctx.lineWidth = 1;
        ctx.globalAlpha = 0.5;
        ctx.beginPath();
        ctx.moveTo(0, offsetY);
        ctx.lineTo(canvas.width, offsetY);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(offsetX, 0);
        ctx.lineTo(offsetX, canvas.height);
        ctx.stroke();
        ctx.globalAlpha = 1.0;

        // Пути (только до currentStep)
        const pathsToDraw = paths.slice(0, currentStep);
        
        pathsToDraw.forEach(function(p) {
            ctx.beginPath();
            ctx.moveTo(p.x1 * zoom + offsetX, -p.y1 * zoom + offsetY);
            ctx.lineTo(p.x2 * zoom + offsetX, -p.y2 * zoom + offsetY);
            
            ctx.lineWidth = p.type === 'G0' ? 1 : 2;
            ctx.globalAlpha = p.type === 'G0' ? 0.5 : 1.0;
            
            if (p.type === 'G0') {
                ctx.strokeStyle = theme.g0;
                ctx.setLineDash([5, 5]);
            } else if (p.type === 'G1') {
                ctx.strokeStyle = theme.g1;
                ctx.setLineDash([]);
            } else {
                ctx.strokeStyle = theme.g2g3;
                ctx.setLineDash([]);
            }

            ctx.stroke();
        });
        ctx.setLineDash([]);
        ctx.globalAlpha = 1.0;
    }

    function updateZoomLabel() {
        document.getElementById('zoom-level').textContent = Math.round(zoom * 100) + '%';
    }

    function fitToView() {
        if (paths.length === 0) return;

        let minX = Infinity, maxX = -Infinity;
        let minY = Infinity, maxY = -Infinity;

        paths.forEach(function(p) {
            minX = Math.min(minX, p.x1, p.x2);
            maxX = Math.max(maxX, p.x1, p.x2);
            minY = Math.min(minY, p.y1, p.y2);
            maxY = Math.max(maxY, p.y1, p.y2);
        });

        const width = maxX - minX || 1;
        const height = maxY - minY || 1;
        const scaleX = (canvas.width * 0.8) / width;
        const scaleY = (canvas.height * 0.8) / height;
        zoom = Math.min(scaleX, scaleY);
        
        offsetX = (canvas.width / 2) - ((minX + maxX) / 2) * zoom;
        offsetY = (canvas.height / 2) + ((minY + maxY) / 2) * zoom;
        
        updateZoomLabel();
        drawCanvas();
    }

    // ==========================================
    // ПАРСЕР G-CODE
    // ==========================================
    function parseGCode(text) {
        const lines = text.split('\n');
        paths = [];
        let currentX = 0, currentY = 0, currentZ = 0;
        let currentType = 'G0';
        let stats = { g0: 0, g1: 0, arcs: 0, dist: 0 };

        lines.forEach(function(line) {
            line = line.split(';')[0].trim();
            if (!line) return;

            const gMatch = line.match(/G([0-3])/i);
            if (gMatch) currentType = 'G' + gMatch[1];

            const xMatch = line.match(/X([-0-9.]+)/i);
            const yMatch = line.match(/Y([-0-9.]+)/i);
            const zMatch = line.match(/Z([-0-9.]+)/i);

            const newX = xMatch ? parseFloat(xMatch[1]) : currentX;
            const newY = yMatch ? parseFloat(yMatch[1]) : currentY;
            const newZ = zMatch ? parseFloat(zMatch[1]) : currentZ;

            if (xMatch || yMatch || zMatch) {
                paths.push({
                    type: currentType,
                    x1: currentX, y1: currentY,
                    x2: newX, y2: newY,
                    z: newZ
                });

                const dx = newX - currentX;
                const dy = newY - currentY;
                stats.dist += Math.sqrt(dx * dx + dy * dy);

                currentX = newX;
                currentY = newY;
                currentZ = newZ;

                if (currentType === 'G0') stats.g0++;
                else if (currentType === 'G1') stats.g1++;
                else if (currentType === 'G2' || currentType === 'G3') stats.arcs++;
            }
        });

        // Обновление UI
        document.getElementById('cmd-count').textContent = paths.length;
        document.getElementById('total-steps').textContent = paths.length;
        document.getElementById('stat-g0').textContent = stats.g0;
        document.getElementById('stat-g1').textContent = stats.g1;
        document.getElementById('stat-arcs').textContent = stats.arcs;
        document.getElementById('stat-dist').textContent = stats.dist.toFixed(1) + ' мм';

        // Сброс текущего шага
        currentStep = paths.length;
        document.getElementById('current-step').textContent = currentStep;

        if (paths.length > 0) {
            fitToView();
        }
    }

    // ==========================================
    // ВОСПРОИЗВЕДЕНИЕ
    // ==========================================
    function updateStepDisplay() {
        document.getElementById('current-step').textContent = currentStep;
        drawCanvas();
    }

    function previousStep() {
        if (currentStep > 0) {
            currentStep--;
            updateStepDisplay();
        }
    }

    function nextStep() {
        if (currentStep < paths.length) {
            currentStep++;
            updateStepDisplay();
        }
    }

    function togglePlay() {
        isPlaying = !isPlaying;
        const playBtn = document.getElementById('btn-play');
        
        if (isPlaying) {
            playBtn.textContent = '⏸';
            playBtn.classList.add('active');
            
            // Если достигли конца, начать сначала
            if (currentStep >= paths.length) {
                currentStep = 0;
            }
            
            playInterval = setInterval(function() {
                if (currentStep < paths.length) {
                    currentStep++;
                    updateStepDisplay();
                } else {
                    stopPlay();
                }
            }, 100 / playSpeed);
        } else {
            stopPlay();
        }
    }

    function stopPlay() {
        isPlaying = false;
        const playBtn = document.getElementById('btn-play');
        playBtn.textContent = '▶';
        playBtn.classList.remove('active');
        
        if (playInterval) {
            clearInterval(playInterval);
            playInterval = null;
        }
    }

    // ==========================================
    // ФАЙЛЫ
    // ==========================================
    function handleFile(file) {
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function(e) {
            const text = e.target.result;
            editor.value = text;
            updateLineNumbers();
            parseGCode(text);
            dropzone.classList.add('hidden');
            drawCanvas();
        };
        reader.readAsText(file);
    }

    document.getElementById('btn-open').addEventListener('click', function() {
        fileInput.click();
    });

    fileInput.addEventListener('change', function(e) {
        if (e.target.files.length > 0) {
            handleFile(e.target.files[0]);
        }
    });

    // Drag & Drop
    container.addEventListener('dragover', function(e) {
        e.preventDefault();
        e.stopPropagation();
        container.style.borderColor = getCurrentTheme().accent;
    });

    container.addEventListener('dragleave', function(e) {
        e.preventDefault();
        e.stopPropagation();
        container.style.borderColor = '';
    });

    container.addEventListener('drop', function(e) {
        e.preventDefault();
        e.stopPropagation();
        container.style.borderColor = '';
        if (e.dataTransfer.files.length > 0) {
            handleFile(e.dataTransfer.files[0]);
        }
    });

    // ==========================================
    // ЗУМ И ПАНОРАМИРОВАНИЕ
    // ==========================================
    document.getElementById('zoom-in').addEventListener('click', function() {
        zoom *= 1.2;
        drawCanvas();
        updateZoomLabel();
    });

    document.getElementById('zoom-out').addEventListener('click', function() {
        zoom /= 1.2;
        drawCanvas();
        updateZoomLabel();
    });

    document.getElementById('zoom-reset').addEventListener('click', function() {
        fitToView();
    });

    // Mouse wheel
    canvas.addEventListener('wheel', function(e) {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.1 : 0.9;
        zoom *= factor;
        drawCanvas();
        updateZoomLabel();
    });

    // Mouse drag
    canvas.addEventListener('mousedown', function(e) {
        isDragging = true;
        lastX = e.clientX;
        lastY = e.clientY;
    });

    window.addEventListener('mouseup', function() {
        isDragging = false;
    });

    window.addEventListener('mousemove', function(e) {
        if (isDragging) {
            offsetX += e.clientX - lastX;
            offsetY += e.clientY - lastY;
            lastX = e.clientX;
            lastY = e.clientY;
            drawCanvas();
        }
    });

    // Touch events
    canvas.addEventListener('touchstart', function(e) {
        e.preventDefault();
        if (e.touches.length === 1) {
            isDragging = true;
            lastX = e.touches[0].clientX;
            lastY = e.touches[0].clientY;
        } else if (e.touches.length === 2) {
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            touchStartDistance = Math.sqrt(dx * dx + dy * dy);
            touchStartZoom = zoom;
        }
    });

    canvas.addEventListener('touchmove', function(e) {
        e.preventDefault();
        if (e.touches.length === 1 && isDragging) {
            offsetX += e.touches[0].clientX - lastX;
            offsetY += e.touches[0].clientY - lastY;
            lastX = e.touches[0].clientX;
            lastY = e.touches[0].clientY;
            drawCanvas();
        } else if (e.touches.length === 2) {
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            const distance = Math.sqrt(dx * dx + dy * dy);
            zoom = touchStartZoom * (distance / touchStartDistance);
            drawCanvas();
            updateZoomLabel();
        }
    });

    canvas.addEventListener('touchend', function() {
        isDragging = false;
    });

    // ==========================================
    // УПРАВЛЕНИЕ
    // ==========================================
    document.getElementById('speed-slider').addEventListener('input', function(e) {
        playSpeed = parseFloat(e.target.value);
        document.getElementById('speed-val').textContent = playSpeed.toFixed(1) + 'x';
        
        // Если воспроизведение активно, перезапустить с новой скоростью
        if (isPlaying) {
            stopPlay();
            togglePlay();
        }
    });

    document.getElementById('btn-prev').addEventListener('click', function() {
        stopPlay();
        previousStep();
    });

    document.getElementById('btn-play').addEventListener('click', function() {
        togglePlay();
    });

    document.getElementById('btn-next').addEventListener('click', function() {
        stopPlay();
        nextStep();
    });

    // ==========================================
    // МОБИЛЬНОЕ ПЕРЕКЛЮЧЕНИЕ
    // ==========================================
    mobileToggle.addEventListener('click', function() {
        panelVisible = !panelVisible;
        if (panelVisible) {
            controlPanel.classList.remove('hidden-mobile');
            viewPanel.classList.remove('expanded-mobile');
            mobileToggle.textContent = 'Скрыть панель';
        } else {
            controlPanel.classList.add('hidden-mobile');
            viewPanel.classList.add('expanded-mobile');
            mobileToggle.textContent = 'Показать панель';
        }
        setTimeout(resizeCanvas, 100);
    });

    // Инициализация мобильного состояния
    if (isMobile) {
        controlPanel.classList.add('hidden-mobile');
        viewPanel.classList.add('expanded-mobile');
    }

    // ==========================================
    // RESIZE
    // ==========================================
    window.addEventListener('resize', function() {
        isMobile = window.innerWidth <= 768;
        resizeCanvas();
    });

    // ==========================================
    // ИНИЦИАЛИЗАЦИЯ
    // ==========================================
    updateLineNumbers();
    resizeCanvas();

    console.log('G-Code Viewer initialized successfully');
})();
