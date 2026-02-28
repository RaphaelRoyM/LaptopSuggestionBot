import React, { useState } from 'react';
import './App.css';

function App() {
  const [prompt, setPrompt] = useState('');
  const [prefs, setPrefs] = useState({});

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!prompt) return;
    try {
      const res = await fetch('/api/preferences', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt }),
      });
      const data = await res.json();
      if (data.preferences) setPrefs(data.preferences);
    } catch (err) {
      console.error(err);
    }
  };

  const removePref = (key) => {
    const newPrefs = { ...prefs };
    delete newPrefs[key];
    setPrefs(newPrefs);
  };

  return (
    <div className="App">
      <form className="search-form" onSubmit={handleSubmit}>
        <input
          type="text"
          placeholder="e.g. gaming laptop under 50000 with gpu rtx 2050"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
        />
        <button type="submit">Search</button>
      </form>
      <div className="preferences">
        {Object.entries(prefs).map(([key, value]) => (
          value !== '' && value != null && (
            <div key={key} className="chip">
              <span>{`${key}: ${value}`}</span>
              <button onClick={() => removePref(key)}>×</button>
            </div>
          )
        ))}
      </div>
    </div>
  );
}

export default App;
