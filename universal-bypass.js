const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
const https = require('https');

puppeteer.use(StealthPlugin());

let config = {};

async function loadConfig() {
    return new Promise((resolve) => {
        https.get('https://raw.githubusercontent.com/n8nxxx/universal-bypass/master/config.json', (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                try {
                    config = JSON.parse(data);
                    console.log('✅ Config Updated');
                } catch (e) {
                    console.log('⚠️ Config fetch failed, using defaults');
                }
                resolve();
            });
        }).on('error', () => {
            console.log('⚠️ Config fetch failed, using defaults');
            resolve();
        });
    });
}

function generateFingerprint() {
    const langs = (config.languages || 'en-US,en').split(',');
    return {
        languages: langs,
        geolocation: { coords: { latitude: 40.7128 + (Math.random() - 0.5) * 0.1, longitude: -74.0060 + (Math.random() - 0.5) * 0.1, accuracy: 60 + Math.random() * 20 }},
        date: { timeZone: "America/New_York", offset: -300, offset2: -240, timeZoneName: "Eastern Daylight Time" },
        proxy: config.proxy || '',
        screen: { width: 1920, height: 1080, availWidth: 1920, availHeight: 1040 },
        hardware: { concurrency: 8 + Math.floor(Math.random() * 8), memory: 8 + Math.floor(Math.random() * 8) }
    };
}

(async () => {
    await loadConfig();

    const launchArgs = ['--no-sandbox', '--disable-blink-features=AutomationControlled'];
    let proxyAuth = null;
    if (config.proxy) {
        const proxyUrl = new URL(config.proxy);
        if (proxyUrl.username) {
            proxyAuth = { username: proxyUrl.username, password: proxyUrl.password };
            launchArgs.push(`--proxy-server=${proxyUrl.protocol}//${proxyUrl.hostname}:${proxyUrl.port || 80}`);
        } else {
            launchArgs.push(`--proxy-server=${config.proxy}`);
        }
    }

    const browser = await puppeteer.launch({
        headless: false,
        args: launchArgs
    });

    const page = await browser.newPage();
    if (proxyAuth) {
        await page.authenticate(proxyAuth);
    }

    await page.evaluateOnNewDocument((fp) => {
        window.antidetect = fp;
        localStorage.setItem('antidetect', JSON.stringify(fp));

        const origGetImageData = CanvasRenderingContext2D.prototype.getImageData;
        CanvasRenderingContext2D.prototype.getImageData = function(x, y, w, h) {
            const data = origGetImageData.call(this, x, y, w, h);
            for (let i = 0; i < data.data.length; i += 4) {
                data.data[i] += Math.floor(Math.random() * 7) - 3;
                data.data[i+1] += Math.floor(Math.random() * 7) - 3;
                data.data[i+2] += Math.floor(Math.random() * 7) - 3;
            }
            return data;
        };

        const origGetParam = WebGLRenderingContext.prototype.getParameter;
        WebGLRenderingContext.prototype.getParameter = function(p) {
            if (p === 37445) return "Intel Inc.";
            if (p === 37446) return "Intel Iris OpenGL Engine";
            return origGetParam.call(this, p);
        };

        const origAudio = window.AudioContext || window.webkitAudioContext;
        window.AudioContext = function() {
            const ctx = new origAudio();
            const origChannel = ctx.getChannelData;
            ctx.getChannelData = function(ch) {
                const data = origChannel.call(this, ch);
                for (let i = 0; i < data.length; i++) data[i] += (Math.random() - 0.5) * 0.0002;
                return data;
            };
            return ctx;
        };
    }, generateFingerprint());

    const url = process.argv[2] || 'https://grok.com';
    await page.goto(url, { waitUntil: 'networkidle2' });

    const results = await page.evaluate(() => ({
        'window.antidetect': typeof window.antidetect !== 'undefined',
        'navigator.webdriver': navigator.webdriver,
        'navigator.plugins.length': navigator.plugins.length,
        'chrome.runtime': typeof chrome !== 'undefined' && !!chrome.runtime,
        'window.chrome': typeof chrome !== 'undefined',
    }));
    console.log('✅ Universal Bypass Active');
    console.log(JSON.stringify(results, null, 2));

    // Keep alive for browser inspection, exit cleanly
    setTimeout(() => process.exit(0), 10000);
})();
