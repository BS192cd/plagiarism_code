import React from 'react';

const ConsentScreen = ({ onConsent }) => {
  return (
    <div className="consent-screen">
      <div className="consent-card">
        <h1>AI-Powered Code Analysis</h1>
        <p>
          This application monitors your coding behavior including keystrokes and paste actions 
          to detect potential plagiarism and analyze coding patterns. Your data will be stored 
          securely and used only for research and analysis purposes.
        </p>
        <p>
          <strong>What we collect:</strong>
          <br />
          • Keystroke timing and patterns
          <br />
          • Paste events and content
          <br />
          • Cursor movements and selections
          <br />
          • Code editing behavior
        </p>
        <p>
          By clicking "I Agree", you consent to this data collection. 
          You can withdraw consent at any time by closing the application.
        </p>
        <div className="consent-buttons">
          <button 
            className="btn btn-primary" 
            onClick={() => onConsent(true)}
          >
            I Agree
          </button>
          <button 
            className="btn btn-secondary" 
            onClick={() => onConsent(false)}
          >
            Decline
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConsentScreen;