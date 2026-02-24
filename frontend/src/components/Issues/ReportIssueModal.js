import React, { useState, useEffect, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { X, MapPin, AlertCircle, CheckCircle, ImagePlus, Trash2, Mic, MicOff } from 'lucide-react';
import api from '../../services/api';
import toast from 'react-hot-toast';

const MAX_IMAGES = 5;

// ── Web Speech API detection ───────────────────────────────────────────────────
const SpeechRecognitionAPI =
  typeof window !== 'undefined'
    ? (window.SpeechRecognition || window.webkitSpeechRecognition || null)
    : null;

const ReportIssueModal = ({ isOpen, onClose, onSuccess }) => {
  const [isLoading, setIsLoading] = useState(false);
  const [location, setLocation] = useState(null);
  const [locationError, setLocationError] = useState('');
  const [locationMode, setLocationMode] = useState('gps'); // 'gps' | 'manual'
  const [addressQuery, setAddressQuery] = useState('');
  const [geocoding, setGeocoding] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [images, setImages] = useState([]);
  const [previews, setPreviews] = useState([]);
  const [duplicateIssue, setDuplicateIssue] = useState(null);

  // ── Voice transcription state ─────────────────────────────────────────────
  const [isRecording, setIsRecording]             = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const recognitionRef = useRef(null);
  const fileInputRef   = useRef(null);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm();

  // Get user location on open
  const detectGPS = () => {
    if (!navigator.geolocation) {
      setLocationError('Geolocation is not supported by your browser.');
      return;
    }
    setGpsLoading(true);
    setLocation(null);
    setLocationError('');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocation({ latitude: position.coords.latitude, longitude: position.coords.longitude });
        setLocationError('');
        setGpsLoading(false);
      },
      (error) => {
        console.error('Geolocation error:', error);
        setLocationError('Location access denied. Switch to manual entry to type coordinates.');
        setGpsLoading(false);
      }
    );
  };

  useEffect(() => {
    if (isOpen && locationMode === 'gps') detectGPS();
  }, [isOpen]);

  // ── Address → coordinates (Nominatim OpenStreetMap) ────────────────────────
  const geocodeAddress = async () => {
    const q = addressQuery.trim();
    if (!q) return;
    setGeocoding(true);
    setLocationError('');
    setLocation(null);
    try {
      const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=1&addressdetails=1`;
      const res = await fetch(url, { headers: { 'Accept-Language': 'en' } });
      const data = await res.json();
      if (data && data.length > 0) {
        const { lat, lon, display_name } = data[0];
        setLocation({ latitude: parseFloat(lat), longitude: parseFloat(lon) });
        setLocationError('');
        // Pre-fill address field with resolved display name if empty
        const currentAddr = watch('location');
        if (!currentAddr) setValue('location', display_name.split(',').slice(0, 3).join(',').trim());
      } else {
        setLocationError('Address not found. Try a more specific address.');
      }
    } catch {
      setLocationError('Could not reach geocoding service. Check your connection.');
    } finally {
      setGeocoding(false);
    }
  };

  // Stop recognition if modal closes while recording
  useEffect(() => {
    if (!isOpen && isRecording) {
      recognitionRef.current?.stop();
      setIsRecording(false);
      setInterimTranscript('');
    }
  }, [isOpen, isRecording]);

  // Clear duplicate warning when the user edits the description
  const watchedDescription = watch('description');
  useEffect(() => {
    if (duplicateIssue) setDuplicateIssue(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchedDescription]);

  // Revoke object URLs on cleanup
  useEffect(() => {
    return () => previews.forEach(url => URL.revokeObjectURL(url));
  }, [previews]);

  // ── Mic toggle ─────────────────────────────────────────────────────────────
  const handleMicToggle = () => {
    if (!SpeechRecognitionAPI) {
      toast.error('Speech recognition is not supported in this browser. Please use Chrome or Edge.');
      return;
    }

    if (isRecording) {
      recognitionRef.current?.stop();
      setIsRecording(false);
      setInterimTranscript('');
      return;
    }

    const recognition = new SpeechRecognitionAPI();
    recognition.continuous     = true;
    recognition.interimResults = true;
    recognition.lang           = 'en-IN';
    recognitionRef.current     = recognition;

    recognition.onstart = () => {
      setIsRecording(true);
      setInterimTranscript('');
    };

    recognition.onend = () => {
      setIsRecording(false);
      setInterimTranscript('');
    };

    recognition.onerror = (e) => {
      setIsRecording(false);
      setInterimTranscript('');
      if (e.error === 'not-allowed') {
        toast.error('Microphone permission denied. Please allow mic access and try again.');
      } else if (e.error !== 'no-speech') {
        toast.error(`Microphone error: ${e.error}`);
      }
    };

    recognition.onresult = (event) => {
      let interim = '';
      let finalText = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const segment = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalText += segment + ' ';
        } else {
          interim += segment;
        }
      }

      setInterimTranscript(interim);

      if (finalText) {
        const current = watch('description') || '';
        const updated = (current + ' ' + finalText).trim();
        setValue('description', updated, { shouldValidate: true });
      }
    };

    recognition.start();
  };

  // ── Image helpers ─────────────────────────────────────────────────────────
  const handleImageSelect = (e) => {
    const files = Array.from(e.target.files);
    if (!files.length) return;

    const remaining = MAX_IMAGES - images.length;
    const toAdd = files.slice(0, remaining);

    if (files.length > remaining) {
      toast.error(`You can upload at most ${MAX_IMAGES} images.`);
    }

    const newPreviews = toAdd.map(f => URL.createObjectURL(f));
    setImages(prev => [...prev, ...toAdd]);
    setPreviews(prev => [...prev, ...newPreviews]);
    e.target.value = '';
  };

  const removeImage = (index) => {
    URL.revokeObjectURL(previews[index]);
    setImages(prev => prev.filter((_, i) => i !== index));
    setPreviews(prev => prev.filter((_, i) => i !== index));
  };

  // ── Submit ─────────────────────────────────────────────────────────────────
  const onSubmit = async (data) => {
    setIsLoading(true);
    if (isRecording) {
      recognitionRef.current?.stop();
      setIsRecording(false);
    }

    // Resolved location — GPS or geocoded address (both stored in `location` state)
    const effectiveLocation = location;

    try {
      let response;

      if (images.length > 0) {
        const formData = new FormData();
        formData.append('title', data.title);
        formData.append('description', data.description);
        if (data.category) formData.append('category', data.category);

        if (effectiveLocation) {
          formData.append('location[coordinates][0]', effectiveLocation.longitude);
          formData.append('location[coordinates][1]', effectiveLocation.latitude);
        }
        if (data.location) formData.append('location[address]', data.location);

        images.forEach(file => formData.append('images', file));

        response = await api.post('/issues', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
      } else {
        const payload = {
          ...data,
          location: effectiveLocation
            ? { coordinates: [effectiveLocation.longitude, effectiveLocation.latitude], address: data.location || '' }
            : { address: data.location || '' },
        };
        response = await api.post('/issues', payload);
      }

      if (response.data.success) {
        toast.success('Issue reported successfully!');
        handleClose();
        onSuccess && onSuccess(response.data.data.issue);
      }
    } catch (error) {
      console.error('Error reporting issue:', error);
      if (error.response?.status === 409 && error.response?.data?.duplicate) {
        setDuplicateIssue(error.response.data.data?.existingIssue || {});
      } else {
        toast.error(error.response?.data?.message || 'Failed to report issue');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleClose = () => {
    if (isRecording) {
      recognitionRef.current?.stop();
      setIsRecording(false);
    }
    reset();
    setLocation(null);
    setLocationError('');
    setLocationMode('gps');
    setAddressQuery('');
    setGeocoding(false);
    setGpsLoading(false);
    setInterimTranscript('');
    previews.forEach(url => URL.revokeObjectURL(url));
    setImages([]);
    setPreviews([]);
    setDuplicateIssue(null);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-md w-full max-h-[90vh] overflow-y-auto">

        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b">
          <h2 className="text-xl font-semibold text-gray-900">Report an Issue</h2>
          <button onClick={handleClose} className="text-gray-400 hover:text-gray-600 transition-colors">
            <X size={24} />
          </button>
        </div>

        {/* Duplicate issue warning banner */}
        {duplicateIssue && (
          <div className="mx-6 mt-4 p-4 bg-amber-50 border border-amber-300 rounded-lg">
            <div className="flex items-start gap-3">
              <AlertCircle className="text-amber-600 flex-shrink-0 mt-0.5" size={18} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-amber-800">This issue has already been reported</p>
                {duplicateIssue.title && (
                  <p className="text-sm text-amber-700 mt-0.5 font-medium truncate">{duplicateIssue.title}</p>
                )}
                {duplicateIssue.description && (
                  <p className="text-xs text-amber-600 mt-1 line-clamp-2">{duplicateIssue.description}</p>
                )}
                <p className="text-xs text-amber-500 mt-1 flex flex-wrap gap-x-2">
                  {duplicateIssue.approvalStatus && (
                    <span>Status: <span className="capitalize font-medium">{duplicateIssue.approvalStatus}</span></span>
                  )}
                  {duplicateIssue.category && <span>{duplicateIssue.category}</span>}
                  {duplicateIssue.createdAt && (
                    <span>Reported {new Date(duplicateIssue.createdAt).toLocaleDateString()}</span>
                  )}
                </p>
              </div>
            </div>
            <p className="text-xs text-amber-700 mt-2 font-medium">
              Submission blocked — you can upvote the existing report to increase its priority.
            </p>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-4">

          {/* Title */}
          <div>
            <label htmlFor="title" className="block text-sm font-medium text-gray-700 mb-1">
              Issue Title *
            </label>
            <input
              type="text"
              id="title"
              {...register('title', {
                required: 'Title is required',
                maxLength: { value: 100, message: 'Title cannot exceed 100 characters' },
              })}
              className={`input w-full ${errors.title ? 'input-error' : ''}`}
              placeholder="Brief description of the issue"
            />
            {errors.title && <p className="mt-1 text-sm text-danger-600">{errors.title.message}</p>}
          </div>

          {/* Description + Voice Input */}
          <div>
            {/* Label row with Speak button */}
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="description" className="block text-sm font-medium text-gray-700">
                Description *
              </label>

              <button
                type="button"
                onClick={handleMicToggle}
                disabled={!SpeechRecognitionAPI}
                title={
                  !SpeechRecognitionAPI
                    ? 'Speech recognition not supported — use Chrome or Edge'
                    : isRecording
                    ? 'Click to stop recording'
                    : 'Click to dictate description'
                }
                className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full transition-all select-none ${
                  !SpeechRecognitionAPI
                    ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                    : isRecording
                    ? 'bg-red-100 text-red-700 ring-2 ring-red-300 animate-pulse'
                    : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                }`}
              >
                {isRecording ? <MicOff size={13} /> : <Mic size={13} />}
                {isRecording ? 'Stop' : 'Speak'}
              </button>
            </div>

            {/* Live interim transcript banner */}
            {isRecording && (
              <div className="mb-1.5 flex items-center gap-2 text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                <span className="inline-block w-2 h-2 rounded-full bg-red-500 animate-pulse flex-shrink-0" />
                <span className="font-medium">Listening…</span>
                {interimTranscript && (
                  <span className="text-gray-500 italic truncate">{interimTranscript}</span>
                )}
              </div>
            )}

            <textarea
              id="description"
              rows={4}
              {...register('description', {
                required: 'Description is required',
                maxLength: { value: 1000, message: 'Description cannot exceed 1000 characters' },
              })}
              className={`input w-full resize-none transition-all ${
                errors.description ? 'input-error' : ''
              } ${isRecording ? 'ring-2 ring-red-200 border-red-300' : ''}`}
              placeholder={isRecording ? 'Listening — speak now…' : 'Provide detailed description of the issue...'}
            />
            {errors.description && (
              <p className="mt-1 text-sm text-danger-600">{errors.description.message}</p>
            )}

            {/* Hint shown when not recording */}
            {!isRecording && SpeechRecognitionAPI && (
              <p className="mt-1 text-xs text-gray-400">
                🎤 Tap <span className="font-medium text-indigo-500">Speak</span> to dictate the description — transcribed automatically
              </p>
            )}
          </div>

          {/* Location */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Location</label>

            {/* Mode toggle */}
            <div className="flex rounded-lg border border-gray-200 overflow-hidden mb-3 text-sm font-medium">
              <button
                type="button"
                onClick={() => { setLocationMode('gps'); setLocationError(''); detectGPS(); }}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 transition ${
                  locationMode === 'gps'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white text-gray-600 hover:bg-gray-50'
                }`}
              >
                <MapPin size={14} /> Use GPS
              </button>
              <button
                type="button"
                onClick={() => { setLocationMode('manual'); setLocation(null); setLocationError(''); }}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 transition border-l border-gray-200 ${
                  locationMode === 'manual'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white text-gray-600 hover:bg-gray-50'
                }`}
              >
                ✏️ Enter Manually
              </button>
            </div>

            {/* GPS mode */}
            {locationMode === 'gps' && (
              <div>
                {gpsLoading && (
                  <div className="flex items-center gap-2 text-sm text-indigo-600 bg-indigo-50 border border-indigo-200 rounded-lg px-3 py-2 mb-2">
                    <div className="animate-spin rounded-full h-3 w-3 border-b-2 border-indigo-600" />
                    Detecting your location…
                  </div>
                )}
                {location && !gpsLoading && (
                  <div className="flex items-center justify-between text-sm text-green-700 bg-green-50 border border-green-200 rounded-lg px-3 py-2 mb-2">
                    <span className="flex items-center gap-1.5">
                      <CheckCircle size={14} />
                      {location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}
                    </span>
                    <button type="button" onClick={detectGPS} className="text-xs text-indigo-600 hover:underline font-medium">Re-detect</button>
                  </div>
                )}
                {locationError && (
                  <div className="flex items-center gap-1.5 text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-2">
                    <AlertCircle size={14} />
                    {locationError}
                  </div>
                )}
              </div>
            )}

            {/* Manual mode — address geocoding */}
            {locationMode === 'manual' && (
              <div className="space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={addressQuery}
                    onChange={e => { setAddressQuery(e.target.value); setLocation(null); setLocationError(''); }}
                    onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), geocodeAddress())}
                    className="input flex-1 text-sm"
                    placeholder="e.g. Banjara Hills, Hyderabad"
                  />
                  <button
                    type="button"
                    onClick={geocodeAddress}
                    disabled={geocoding || !addressQuery.trim()}
                    className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white text-sm font-medium rounded-lg transition flex items-center gap-1.5 whitespace-nowrap"
                  >
                    {geocoding ? (
                      <><div className="animate-spin rounded-full h-3 w-3 border-b-2 border-white" /> Finding…</>
                    ) : (
                      <><MapPin size={13} /> Find</>
                    )}
                  </button>
                </div>
                {location && !geocoding && (
                  <p className="text-xs text-green-600 flex items-center gap-1">
                    <CheckCircle size={12} /> Found: {location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}
                  </p>
                )}
                {locationError && locationMode === 'manual' && (
                  <p className="text-xs text-amber-700 flex items-center gap-1">
                    <AlertCircle size={12} /> {locationError}
                  </p>
                )}
              </div>
            )}

            {/* Address text input (always shown) */}
            <div className="relative mt-2">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <MapPin className="h-4 w-4 text-gray-400" />
              </div>
              <input
                type="text"
                id="location"
                {...register('location')}
                className="input w-full pl-9 text-sm"
                placeholder="Address or landmark (optional)"
              />
            </div>
          </div>

          {/* Priority — AI computed */}
          <div className="text-sm text-gray-500">Priority will be automatically computed by UrbanPulse AI</div>

          {/* Category */}
          <div>
            <label htmlFor="category" className="block text-sm font-medium text-gray-700 mb-1">
              Category
            </label>
            <select id="category" {...register('category')} className="input w-full">
              <option value="Infrastructure">Infrastructure</option>
              <option value="Safety">Safety</option>
              <option value="Environment">Environment</option>
              <option value="Transportation">Transportation</option>
              <option value="Utilities">Utilities</option>
              <option value="Other">Other</option>
            </select>
          </div>

          {/* Images */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Photos (optional, up to {MAX_IMAGES})
            </label>

            {previews.length > 0 && (
              <div className="grid grid-cols-3 gap-2 mb-2">
                {previews.map((src, idx) => (
                  <div key={idx} className="relative group">
                    <img
                      src={src}
                      alt={`preview-${idx}`}
                      className="h-20 w-full object-cover rounded-md border border-gray-200"
                    />
                    <button
                      type="button"
                      onClick={() => removeImage(idx)}
                      className="absolute top-1 right-1 bg-red-500 text-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                      title="Remove"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {images.length < MAX_IMAGES && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-2 px-3 py-2 border border-dashed border-gray-300 rounded-md text-sm text-gray-600 hover:border-primary-400 hover:text-primary-600 transition-colors w-full justify-center"
              >
                <ImagePlus size={16} />
                {images.length === 0 ? 'Add photos' : 'Add more photos'}
              </button>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/gif,image/webp"
              multiple
              className="hidden"
              onChange={handleImageSelect}
            />
            <p className="mt-1 text-xs text-gray-400">JPEG, PNG, GIF or WebP — max 5 MB each</p>
          </div>

          {/* Submit */}
          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={handleClose}
              className="flex-1 btn btn-secondary"
              disabled={isLoading}
            >
              Cancel
            </button>
            <button type="submit" disabled={isLoading || !!duplicateIssue} className="flex-1 btn btn-primary disabled:opacity-50 disabled:cursor-not-allowed">
              {isLoading ? (
                <div className="flex items-center justify-center">
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2" />
                  Reporting...
                </div>
              ) : (
                'Report Issue'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ReportIssueModal;
