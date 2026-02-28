require('dotenv').config();
const express = require('express');
const fs = require('fs');
const path = require('path');
const csv = require('csv-parser');
const OpenAI = require('openai');

const app = express();
const port = process.env.PORT || 3001;

app.use(express.json());

// ---------- load & normalize laptop data ----------
let laptops = [];
let normalizedLaptops = [];

function normalizeLaptops() {
  const numericCols = new Set();

  // determine numeric columns
  laptops.forEach(r => {
    Object.entries(r).forEach(([k, v]) => {
      const num = parseFloat(v);
      if (!isNaN(num)) numericCols.add(k);
    });
  });

  const minMax = {};
  numericCols.forEach(col => {
    const vals = laptops
      .map(r => parseFloat(r[col]))
      .filter(v => !isNaN(v));
    minMax[col] = { min: Math.min(...vals), max: Math.max(...vals) };
  });

  normalizedLaptops = laptops.map(r => {
    const nr = { ...r };
    numericCols.forEach(col => {
      const val = parseFloat(r[col]);
      if (!isNaN(val)) {
        const { min, max } = minMax[col];
        nr[col] = max > min ? ((val - min) / (max - min)) * 10 : 0;
      }
    });
    return nr;
  });
}

// read CSV on startup
fs.createReadStream(path.join(__dirname, '../laptops.csv'))
  .pipe(csv())
  .on('data', row => laptops.push(row))
  .on('end', () => {
    normalizeLaptops();
    console.log('Loaded and normalized', laptops.length, 'laptops');
  });

// ---------- OpenAI configuration ----------
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY || '' });

// test route
app.get('/api/hello', (req, res) => {
  res.json({ message: 'Hello from Express!' });
});

// return normalized laptop list
app.get('/api/laptops', (req, res) => {
  res.json({ laptops: normalizedLaptops });
});

// parse preferences from free‑form prompt
app.post('/api/preferences', async (req, res) => {
  const { prompt } = req.body;
  if (!prompt) return res.status(400).json({ error: 'prompt required' });

  // if no API key configured, return a simple mocked parse to keep frontend working
  if (!process.env.OPENAI_API_KEY) {
    console.warn('OPENAI_API_KEY not set; returning mock preferences');
    // very basic heuristics
    const mock = {};
    if (/gaming/i.test(prompt)) mock.laptopType = 'gaming';
    const budgetMatch = prompt.match(/(under|below)\s*(\d+)/i);
    if (budgetMatch) mock.budget = parseInt(budgetMatch[2], 10);
    const gpuMatch = prompt.match(/(rtx\s*\d+)/i);
    if (gpuMatch) {
      mock.gpu = gpuMatch[1].toUpperCase().replace(' ', '');
      mock.gpuType = 'dedicated';
    }
    return res.json({ preferences: mock });
  }

  try {
    const systemMsg = `You are a helpful assistant that extracts user laptop preferences from a single sentence. ` +
      `Return a JSON object with the following keys: laptopType, brand ,Model, Price, Rating, processor_brand, processor_tier, num_cores, num_threads, ram_memory, primary_storage_type, primary_storage_capacity, secondary_storage_type, secondary_storage_capacity, gpu_brand, gpu_type, is_touch_screen, display_size, resolution_width, resolution_height, OS, year_of_warranty. ` +
      `The values should be simple strings or numbers. Example: {"laptopType":"high performance","budget":50000,"gpuType":"dedicated","gpu":"RTX2050"}. ` +
      `the laptopType can be high performance medium performance or low performance.`+
      `If you cannot determine a value, return an empty string or null.`;

    const completion = await openai.chat.completions.create({
      model: 'gpt-3.5-turbo',
      messages: [
        { role: 'system', content: systemMsg },
        { role: 'user', content: prompt }
      ],
      temperature: 0
    });

    // response structure may vary; try to extract text
    const text = completion.choices && completion.choices[0] && completion.choices[0].message
      ? completion.choices[0].message.content
      : completion.choices[0].text || '';
    let preferences = {};
    try {
      preferences = JSON.parse(text);
    } catch (e) {
      // fallback: send raw text
      preferences = { raw: text };
    }

    res.json({ preferences });
  } catch (err) {
    console.error('error parsing preferences', err);
    res.status(500).json({ error: 'failed to parse preferences' });
  }
});

app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});
