const fs = require('fs');
const path = require('path');

/**
 * Audio Transcription Service
 * Provides a pluggable interface for audio transcription services
 */
class TranscriptionService {
  constructor() {
    this.transcriptionEndpoint = process.env.TRANSCRIPTION_API_ENDPOINT;
    this.transcriptionApiKey = process.env.TRANSCRIPTION_API_KEY;
    this.transcriptionProvider = process.env.TRANSCRIPTION_PROVIDER || 'assemblyai'; // assemblyai, whisper, etc.
  }

  /**
   * Transcribe audio file using configured service
   */
  async transcribeAudio(audioFilePath, options = {}) {
    try {
      // Check if file exists
      if (!fs.existsSync(audioFilePath)) {
        throw new Error('Audio file not found');
      }

      // Try configured transcription service first
      if (this.transcriptionEndpoint && this.transcriptionApiKey) {
        const result = await this.callTranscriptionService(audioFilePath, options);
        if (result) {
          return result;
        }
      }

      // Fallback to mock transcription for development
      if (process.env.NODE_ENV === 'development') {
        return this.mockTranscription(audioFilePath, options);
      }

      throw new Error('No transcription service configured');
    } catch (error) {
      console.error('Transcription error:', error);
      throw error;
    }
  }

  /**
   * Call external transcription service
   */
  async callTranscriptionService(audioFilePath, options) {
    try {
      const audioBuffer = fs.readFileSync(audioFilePath);
      
      let response;
      
      switch (this.transcriptionProvider.toLowerCase()) {
        case 'assemblyai':
          response = await this.callAssemblyAI(audioBuffer, options);
          break;
        case 'whisper':
          response = await this.callWhisperAPI(audioBuffer, options);
          break;
        default:
          response = await this.callGenericAPI(audioBuffer, options);
      }

      if (!response.ok) {
        throw new Error(`Transcription service responded with status: ${response.status}`);
      }

      const result = await response.json();
      return this.parseTranscriptionResult(result);
    } catch (error) {
      console.error('Transcription service call failed:', error);
      return null;
    }
  }

  /**
   * Call AssemblyAI transcription service
   */
  async callAssemblyAI(audioBuffer, options) {
    const response = await fetch(this.transcriptionEndpoint, {
      method: 'POST',
      headers: {
        'Authorization': this.transcriptionApiKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        audio_data: audioBuffer.toString('base64'),
        language_code: options.language || 'en',
        punctuate: true,
        format_text: true,
        speaker_labels: options.speakerLabels || false
      })
    });

    return response;
  }

  /**
   * Call Whisper API (OpenAI)
   */
  async callWhisperAPI(audioBuffer, options) {
    const formData = new FormData();
    formData.append('file', new Blob([audioBuffer]), 'audio.wav');
    formData.append('model', 'whisper-1');
    formData.append('language', options.language || 'en');

    const response = await fetch(this.transcriptionEndpoint, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.transcriptionApiKey}`
      },
      body: formData
    });

    return response;
  }

  /**
   * Call generic transcription API
   */
  async callGenericAPI(audioBuffer, options) {
    const formData = new FormData();
    formData.append('audio', new Blob([audioBuffer]), 'audio.wav');
    formData.append('language', options.language || 'en');

    const response = await fetch(this.transcriptionEndpoint, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.transcriptionApiKey}`
      },
      body: formData
    });

    return response;
  }

  /**
   * Parse transcription result based on provider
   */
  parseTranscriptionResult(result) {
    switch (this.transcriptionProvider.toLowerCase()) {
      case 'assemblyai':
        return {
          text: result.text || '',
          confidence: result.confidence || 0.8,
          words: result.words || [],
          duration: result.audio_duration || 0
        };
      case 'whisper':
        return {
          text: result.text || '',
          confidence: 0.9, // Whisper doesn't provide confidence scores
          words: [],
          duration: 0
        };
      default:
        return {
          text: result.text || result.transcript || '',
          confidence: result.confidence || 0.8,
          words: result.words || [],
          duration: result.duration || 0
        };
    }
  }

  /**
   * Mock transcription for development
   */
  mockTranscription(audioFilePath, options) {
    const filename = path.basename(audioFilePath);
    
    // Generate mock transcription based on filename
    const mockTexts = [
      "This is a mock transcription of the audio file. The issue reported appears to be related to infrastructure problems in the local area.",
      "Mock audio transcription: There seems to be a safety concern that needs immediate attention from city officials.",
      "Transcription: Environmental issue detected in the neighborhood requiring community awareness and action.",
      "Audio content: Transportation-related problem reported by local residents affecting daily commute.",
      "Mock transcript: Utility service disruption affecting multiple households in the vicinity."
    ];

    const randomIndex = Math.floor(Math.random() * mockTexts.length);
    
    return {
      text: mockTexts[randomIndex],
      confidence: 0.85,
      words: mockTexts[randomIndex].split(' ').map(word => ({
        text: word,
        confidence: 0.85,
        start: 0,
        end: 0
      })),
      duration: 30
    };
  }

  /**
   * Get transcription status
   */
  async getTranscriptionStatus(transcriptionId) {
    if (!this.transcriptionEndpoint || !this.transcriptionApiKey) {
      return { status: 'not_configured' };
    }

    try {
      const response = await fetch(`${this.transcriptionEndpoint}/${transcriptionId}`, {
        headers: {
          'Authorization': this.transcriptionApiKey
        }
      });

      if (!response.ok) {
        throw new Error(`Status check failed: ${response.status}`);
      }

      const result = await response.json();
      return {
        status: result.status || 'unknown',
        progress: result.progress || 0,
        text: result.text || ''
      };
    } catch (error) {
      console.error('Transcription status check failed:', error);
      return { status: 'error', error: error.message };
    }
  }
}

module.exports = new TranscriptionService(); 