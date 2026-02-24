const Alert = require('../models/Alert');

/**
 * External API Service
 * Integrates with external APIs for air quality, traffic, and weather data
 */
class ExternalAPIService {
  constructor() {
    // Air Quality API configuration
    this.airQualityAPI = {
      url: process.env.AIR_QUALITY_API_URL,
      key: process.env.AIR_QUALITY_API_KEY,
      provider: process.env.AIR_QUALITY_PROVIDER || 'iqair' // iqair, openaq, etc.
    };

    // Traffic API configuration
    this.trafficAPI = {
      url: process.env.TRAFFIC_API_URL,
      key: process.env.TRAFFIC_API_KEY,
      provider: process.env.TRAFFIC_PROVIDER || 'tomtom' // tomtom, google, etc.
    };

    // Weather API configuration
    this.weatherAPI = {
      url: process.env.WEATHER_API_URL,
      key: process.env.WEATHER_API_KEY,
      provider: process.env.WEATHER_PROVIDER || 'openweather' // openweather, accuweather, etc.
    };

    // Default city coordinates (can be overridden)
    this.defaultCity = {
      name: process.env.DEFAULT_CITY_NAME || 'New York',
      coordinates: [
        parseFloat(process.env.DEFAULT_CITY_LONGITUDE || -74.006),
        parseFloat(process.env.DEFAULT_CITY_LATITUDE || 40.7128)
      ]
    };
  }

  /**
   * Fetch air quality data
   */
  async fetchAirQualityData(location = null) {
    try {
      if (!this.airQualityAPI.url || !this.airQualityAPI.key) {
        console.warn('Air quality API not configured');
        return null;
      }

      const coords = location || this.defaultCity.coordinates;
      let response;

      switch (this.airQualityAPI.provider.toLowerCase()) {
        case 'iqair':
          response = await this.fetchIQAirData(coords);
          break;
        case 'openaq':
          response = await this.fetchOpenAQData(coords);
          break;
        default:
          response = await this.fetchGenericAirQualityData(coords);
      }

      if (response) {
        return this.processAirQualityData(response, coords);
      }

      return null;
    } catch (error) {
      console.error('Error fetching air quality data:', error);
      return null;
    }
  }

  /**
   * Fetch IQAir data
   */
  async fetchIQAirData(coordinates) {
    const [longitude, latitude] = coordinates;
    const url = `${this.airQualityAPI.url}/v2/nearest_city?lat=${latitude}&lon=${longitude}&key=${this.airQualityAPI.key}`;

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`IQAir API responded with status: ${response.status}`);
    }

    return await response.json();
  }

  /**
   * Fetch OpenAQ data
   */
  async fetchOpenAQData(coordinates) {
    const [longitude, latitude] = coordinates;
    const url = `${this.airQualityAPI.url}/v2/measurements?coordinates=${latitude},${longitude}&radius=10000&limit=1`;

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`OpenAQ API responded with status: ${response.status}`);
    }

    return await response.json();
  }

  /**
   * Fetch generic air quality data
   */
  async fetchGenericAirQualityData(coordinates) {
    const [longitude, latitude] = coordinates;
    const url = `${this.airQualityAPI.url}?lat=${latitude}&lon=${longitude}&appid=${this.airQualityAPI.key}`;

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Air quality API responded with status: ${response.status}`);
    }

    return await response.json();
  }

  /**
   * Process air quality data into standardized format
   */
  processAirQualityData(data, coordinates) {
    let processedData = {
      coordinates,
      timestamp: new Date(),
      source: this.airQualityAPI.provider
    };

    if (this.airQualityAPI.provider === 'iqair') {
      const current = data.data?.current;
      if (current) {
        processedData.aqi = current.pollution?.aqius || 0;
        processedData.pm25 = current.pollution?.pm25 || 0;
        processedData.pm10 = current.pollution?.pm10 || 0;
        processedData.no2 = current.pollution?.no2 || 0;
        processedData.so2 = current.pollution?.so2 || 0;
        processedData.o3 = current.pollution?.o3 || 0;
        processedData.co = current.pollution?.co || 0;
      }
    } else if (this.airQualityAPI.provider === 'openaq') {
      const measurement = data.results?.[0];
      if (measurement) {
        processedData.aqi = this.calculateAQI(measurement);
        processedData.pm25 = measurement.measurements?.find(m => m.parameter === 'pm25')?.value || 0;
        processedData.pm10 = measurement.measurements?.find(m => m.parameter === 'pm10')?.value || 0;
        processedData.no2 = measurement.measurements?.find(m => m.parameter === 'no2')?.value || 0;
        processedData.so2 = measurement.measurements?.find(m => m.parameter === 'so2')?.value || 0;
        processedData.o3 = measurement.measurements?.find(m => m.parameter === 'o3')?.value || 0;
      }
    } else {
      // Generic processing
      processedData.aqi = data.aqi || data.index || 0;
      processedData.pm25 = data.pm25 || data.pm2_5 || 0;
      processedData.pm10 = data.pm10 || 0;
      processedData.no2 = data.no2 || 0;
      processedData.so2 = data.so2 || 0;
      processedData.o3 = data.o3 || 0;
      processedData.co = data.co || 0;
    }

    return processedData;
  }

  /**
   * Calculate AQI from pollutant concentrations
   */
  calculateAQI(measurement) {
    // Simplified AQI calculation
    const pm25 = measurement.measurements?.find(m => m.parameter === 'pm25')?.value || 0;
    const pm10 = measurement.measurements?.find(m => m.parameter === 'pm10')?.value || 0;

    if (pm25 > 0) {
      if (pm25 <= 12) return Math.round((pm25 / 12) * 50);
      if (pm25 <= 35.4) return Math.round(51 + ((pm25 - 12.1) / 23.3) * 49);
      if (pm25 <= 55.4) return Math.round(101 + ((pm25 - 35.5) / 19.9) * 49);
      if (pm25 <= 150.4) return Math.round(151 + ((pm25 - 55.5) / 94.9) * 49);
      if (pm25 <= 250.4) return Math.round(201 + ((pm25 - 150.5) / 99.9) * 49);
      return Math.round(301 + ((pm25 - 250.5) / 249.5) * 199);
    }

    return 0;
  }

  /**
   * Fetch traffic data
   */
  async fetchTrafficData(location = null) {
    try {
      if (!this.trafficAPI.url || !this.trafficAPI.key) {
        console.warn('Traffic API not configured');
        return null;
      }

      const coords = location || this.defaultCity.coordinates;
      let response;

      switch (this.trafficAPI.provider.toLowerCase()) {
        case 'tomtom':
          response = await this.fetchTomTomTrafficData(coords);
          break;
        case 'google':
          response = await this.fetchGoogleTrafficData(coords);
          break;
        default:
          response = await this.fetchGenericTrafficData(coords);
      }

      if (response) {
        return this.processTrafficData(response, coords);
      }

      return null;
    } catch (error) {
      console.error('Error fetching traffic data:', error);
      return null;
    }
  }

  /**
   * Fetch TomTom traffic data
   */
  async fetchTomTomTrafficData(coordinates) {
    const [longitude, latitude] = coordinates;
    const url = `${this.trafficAPI.url}/flowSegmentData/relative0/10/json?point=${latitude},${longitude}&unit=KMPH&key=${this.trafficAPI.key}`;

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`TomTom API responded with status: ${response.status}`);
    }

    return await response.json();
  }

  /**
   * Fetch Google traffic data (simplified)
   */
  async fetchGoogleTrafficData(coordinates) {
    const [longitude, latitude] = coordinates;
    const url = `${this.trafficAPI.url}?origins=${latitude},${longitude}&destinations=${latitude},${longitude}&key=${this.trafficAPI.key}`;

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Google API responded with status: ${response.status}`);
    }

    return await response.json();
  }

  /**
   * Fetch generic traffic data
   */
  async fetchGenericTrafficData(coordinates) {
    const [longitude, latitude] = coordinates;
    const url = `${this.trafficAPI.url}?lat=${latitude}&lon=${longitude}&key=${this.trafficAPI.key}`;

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Traffic API responded with status: ${response.status}`);
    }

    return await response.json();
  }

  /**
   * Process traffic data into standardized format
   */
  processTrafficData(data, coordinates) {
    let processedData = {
      coordinates,
      timestamp: new Date(),
      source: this.trafficAPI.provider
    };

    if (this.trafficAPI.provider === 'tomtom') {
      const flowSegmentData = data.flowSegmentData;
      if (flowSegmentData) {
        processedData.traffic_level = this.mapTomTomTrafficLevel(flowSegmentData.currentSpeed, flowSegmentData.freeFlowSpeed);
        processedData.current_speed = flowSegmentData.currentSpeed;
        processedData.free_flow_speed = flowSegmentData.freeFlowSpeed;
        processedData.confidence = flowSegmentData.confidence;
      }
    } else if (this.trafficAPI.provider === 'google') {
      const element = data.rows?.[0]?.elements?.[0];
      if (element) {
        processedData.traffic_level = this.mapGoogleTrafficLevel(element.duration_in_traffic?.text);
        processedData.duration = element.duration?.value;
        processedData.duration_in_traffic = element.duration_in_traffic?.value;
      }
    } else {
      // Generic processing
      processedData.traffic_level = data.traffic_level || data.level || 'medium';
      processedData.current_speed = data.current_speed || data.speed || 0;
      processedData.free_flow_speed = data.free_flow_speed || data.free_speed || 0;
    }

    return processedData;
  }

  /**
   * Map TomTom traffic levels
   */
  mapTomTomTrafficLevel(currentSpeed, freeFlowSpeed) {
    if (!currentSpeed || !freeFlowSpeed) return 'medium';
    
    const ratio = currentSpeed / freeFlowSpeed;
    if (ratio >= 0.8) return 'low';
    if (ratio >= 0.6) return 'medium';
    if (ratio >= 0.4) return 'high';
    return 'severe';
  }

  /**
   * Map Google traffic levels
   */
  mapGoogleTrafficLevel(durationInTraffic) {
    if (!durationInTraffic) return 'medium';
    // Simplified mapping - in practice, you'd compare with normal duration
    return 'medium';
  }

  /**
   * Create or update alerts from external API data
   */
  async createOrUpdateAlerts() {
    try {
      const results = {
        airQuality: null,
        traffic: null,
        created: 0,
        updated: 0
      };

      // Fetch air quality data
      const airQualityData = await this.fetchAirQualityData();
      if (airQualityData && airQualityData.aqi > 0) {
        results.airQuality = await this.processAirQualityAlert(airQualityData);
      }

      // Fetch traffic data
      const trafficData = await this.fetchTrafficData();
      if (trafficData && trafficData.traffic_level) {
        results.traffic = await this.processTrafficAlert(trafficData);
      }

      return results;
    } catch (error) {
      console.error('Error creating/updating alerts:', error);
      throw error;
    }
  }

  /**
   * Process air quality data into alert
   */
  async processAirQualityAlert(data) {
    const severity = this.getAirQualitySeverity(data.aqi);
    
    // Check if alert already exists
    let alert = await Alert.findOne({
      type: 'air_quality',
      source: 'api',
      sourceName: this.airQualityAPI.provider,
      status: 'active'
    });

    if (alert) {
      // Update existing alert
      alert.updateFromAPI(data);
      await alert.save();
      return { action: 'updated', alert };
    } else {
      // Create new alert if AQI is concerning
      if (data.aqi >= 100) {
        alert = new Alert({
          title: `Air Quality Alert - AQI: ${data.aqi}`,
          description: this.getAirQualityDescription(data.aqi),
          type: 'air_quality',
          severity: severity,
          source: 'api',
          sourceName: this.airQualityAPI.provider,
          location: {
            type: 'Point',
            coordinates: data.coordinates
          },
          data: data,
          metrics: {
            airQualityIndex: data.aqi
          }
        });

        await alert.save();
        return { action: 'created', alert };
      }
    }

    return null;
  }

  /**
   * Process traffic data into alert
   */
  async processTrafficAlert(data) {
    const severity = this.getTrafficSeverity(data.traffic_level);
    
    // Check if alert already exists
    let alert = await Alert.findOne({
      type: 'traffic',
      source: 'api',
      sourceName: this.trafficAPI.provider,
      status: 'active'
    });

    if (alert) {
      // Update existing alert
      alert.updateFromAPI(data);
      await alert.save();
      return { action: 'updated', alert };
    } else {
      // Create new alert if traffic is severe
      if (data.traffic_level === 'severe' || data.traffic_level === 'high') {
        alert = new Alert({
          title: `Traffic Alert - ${data.traffic_level.toUpperCase()} congestion`,
          description: this.getTrafficDescription(data.traffic_level),
          type: 'traffic',
          severity: severity,
          source: 'api',
          sourceName: this.trafficAPI.provider,
          location: {
            type: 'Point',
            coordinates: data.coordinates
          },
          data: data,
          metrics: {
            trafficLevel: data.traffic_level
          }
        });

        await alert.save();
        return { action: 'created', alert };
      }
    }

    return null;
  }

  /**
   * Get air quality severity based on AQI
   */
  getAirQualitySeverity(aqi) {
    if (aqi >= 300) return 'critical';
    if (aqi >= 200) return 'high';
    if (aqi >= 100) return 'medium';
    return 'low';
  }

  /**
   * Get traffic severity based on traffic level
   */
  getTrafficSeverity(trafficLevel) {
    if (trafficLevel === 'severe') return 'high';
    if (trafficLevel === 'high') return 'medium';
    return 'low';
  }

  /**
   * Get air quality description
   */
  getAirQualityDescription(aqi) {
    if (aqi >= 300) return 'Hazardous air quality conditions. Avoid outdoor activities.';
    if (aqi >= 200) return 'Very unhealthy air quality. Limit outdoor activities.';
    if (aqi >= 150) return 'Unhealthy air quality for sensitive groups.';
    if (aqi >= 100) return 'Moderate air quality. Some outdoor activities may be affected.';
    return 'Good air quality conditions.';
  }

  /**
   * Get traffic description
   */
  getTrafficDescription(trafficLevel) {
    if (trafficLevel === 'severe') return 'Severe traffic congestion. Expect significant delays.';
    if (trafficLevel === 'high') return 'High traffic congestion. Plan for delays.';
    if (trafficLevel === 'medium') return 'Moderate traffic conditions.';
    return 'Normal traffic flow.';
  }
}

module.exports = new ExternalAPIService(); 