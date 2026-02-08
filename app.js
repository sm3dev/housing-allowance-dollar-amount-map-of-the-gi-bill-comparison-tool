/**
 * GI Bill Housing Benefit Map Application
 * Main application logic for displaying institutions on an interactive map
 */

// Global state
const state = {
    institutions: [],
    filteredInstitutions: [],
    map: null,
    markerClusterGroup: null,
    minBAH: 0,
    maxBAH: 6000,
    searchTerm: '',
    showHigherEd: true,
    showK12: true,
    showTechnical: true,
    showFlight: true,
    showEmployers: true,
    locations: {} // Will store unique locations with coordinates
};

// Loading state management
const loadingState = {
    isVisible: false,
    minDisplayTime: 150  // Minimum ms to show loading to prevent flash
};

/**
 * Show loading indicator
 */
function showLoading() {
    const loadingEl = document.getElementById('loading');
    loadingEl.classList.remove('hidden');
    loadingState.isVisible = true;
    loadingState.startTime = Date.now();
}

/**
 * Hide loading indicator with minimum display time
 */
function hideLoading() {
    if (!loadingState.isVisible) return;

    const loadingEl = document.getElementById('loading');
    const elapsed = Date.now() - loadingState.startTime;
    const remaining = Math.max(0, loadingState.minDisplayTime - elapsed);

    setTimeout(() => {
        loadingEl.classList.add('hidden');
        loadingState.isVisible = false;
    }, remaining);
}

/**
 * Update loading message
 */
function setLoadingMessage(message) {
    const messageEl = document.getElementById('loading-message');
    if (messageEl) messageEl.textContent = message;
}

// Initialize application
document.addEventListener('DOMContentLoaded', () => {
    initializeMap();
    loadInstitutionData();
    setupEventListeners();
});

/**
 * Initialize Leaflet map
 */
function initializeMap() {
    // Create map centered on continental US
    state.map = L.map('map', {
        center: [39.8283, -98.5795],
        zoom: 5,
        minZoom: 3,
        maxZoom: 18
    });

    // Add OpenStreetMap tile layer
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19
    }).addTo(state.map);

    // Initialize marker cluster group
    state.markerClusterGroup = L.markerClusterGroup({
        chunkedLoading: true,
        spiderfyOnMaxZoom: true,
        showCoverageOnHover: false,
        zoomToBoundsOnClick: true,
        maxClusterRadius: 60,
        iconCreateFunction: createClusterIcon
    });

    state.map.addLayer(state.markerClusterGroup);
}

/**
 * Create custom cluster icon with average BAH
 */
function createClusterIcon(cluster) {
    const markers = cluster.getAllChildMarkers();
    const totalBAH = markers.reduce((sum, marker) => sum + marker.options.institution.bah, 0);
    const avgBAH = Math.round(totalBAH / markers.length);
    const color = getBahColor(avgBAH);

    return L.divIcon({
        html: `<div style="background-color: ${color}"><span>${markers.length}<br>$${formatNumber(avgBAH)}</span></div>`,
        className: 'marker-cluster',
        iconSize: L.point(48, 48)
    });
}

/**
 * Load institution data from JSON
 */
async function loadInstitutionData() {
    const loading = document.getElementById('loading');

    try {
        const response = await fetch('institutions.json');
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const allData = await response.json();

        // Filter out institutions with coordinate warnings
        state.institutions = allData.filter(inst => !inst.coord_warning);
        state.filteredInstitutions = [...state.institutions];

        const excludedCount = allData.length - state.institutions.length;
        if (excludedCount > 0) {
            console.log(`Excluded ${excludedCount} institutions with coordinate mismatches`);
            document.getElementById('excluded-count').textContent = excludedCount;
        } else {
            // Hide the warning if no exclusions
            const warningEl = document.querySelector('.bg-amber-50');
            if (warningEl) warningEl.style.display = 'none';
        }

        // Update min/max BAH based on actual data
        const bahValues = state.institutions.map(i => i.bah);
        const minBahData = Math.min(...bahValues);
        const maxBahData = Math.max(...bahValues);

        // Update filter ranges
        document.getElementById('min-bah').max = maxBahData;
        document.getElementById('max-bah').max = maxBahData;
        document.getElementById('max-bah').value = maxBahData;
        document.getElementById('min-bah-text').max = maxBahData;
        document.getElementById('max-bah-text').max = maxBahData;
        document.getElementById('max-bah-text').value = maxBahData;
        document.getElementById('max-bah-label').textContent = `$${formatNumber(maxBahData)}`;

        state.maxBAH = maxBahData;

        // Build locations database
        buildLocationsDatabase();

        // Update UI
        updateStatistics();
        renderMarkers();

        // Hide loading indicator
        setLoadingMessage('Loading institution data...'); // Reset to default
        loading.classList.add('hidden');

        console.log(`Loaded ${state.institutions.length} institutions`);
    } catch (error) {
        console.error('Error loading institution data:', error);
        loading.innerHTML = `
            <div class="spinner"></div>
            <p style="color: #ef4444; margin-top: 1rem;">
                Error loading data. Please check that institutions.json exists.
            </p>
        `;
    }
}

/**
 * Build locations database from institutions
 */
function buildLocationsDatabase() {
    const cityLocations = {};
    const stateLocations = {};
    const zipLocations = {};

    // Aggregate locations from institutions
    state.institutions.forEach(inst => {
        // Cities
        const cityKey = `${inst.city}, ${inst.state}`.toUpperCase();
        if (!cityLocations[cityKey]) {
            cityLocations[cityKey] = {
                name: `${inst.city}, ${inst.state}`,
                type: 'city',
                lats: [],
                lons: [],
                count: 0
            };
        }
        cityLocations[cityKey].lats.push(inst.lat);
        cityLocations[cityKey].lons.push(inst.lon);
        cityLocations[cityKey].count++;

        // States
        const stateKey = inst.state.toUpperCase();
        if (!stateLocations[stateKey]) {
            stateLocations[stateKey] = {
                name: inst.state,
                type: 'state',
                lats: [],
                lons: [],
                count: 0
            };
        }
        stateLocations[stateKey].lats.push(inst.lat);
        stateLocations[stateKey].lons.push(inst.lon);
        stateLocations[stateKey].count++;

        // ZIP codes
        const zipKey = inst.zip.toString().toUpperCase();
        if (!zipLocations[zipKey]) {
            zipLocations[zipKey] = {
                name: `${inst.zip} (${inst.city}, ${inst.state})`,
                type: 'zip',
                lats: [],
                lons: [],
                count: 0
            };
        }
        zipLocations[zipKey].lats.push(inst.lat);
        zipLocations[zipKey].lons.push(inst.lon);
        zipLocations[zipKey].count++;
    });

    // Calculate center coordinates for each location
    const calculateCenter = (locations) => {
        return Object.entries(locations).map(([key, data]) => {
            const avgLat = data.lats.reduce((a, b) => a + b, 0) / data.lats.length;
            const avgLon = data.lons.reduce((a, b) => a + b, 0) / data.lons.length;
            return {
                key,
                name: data.name,
                type: data.type,
                lat: avgLat,
                lon: avgLon,
                count: data.count,
                searchText: data.name.toLowerCase()
            };
        });
    };

    state.locations = {
        cities: calculateCenter(cityLocations),
        states: calculateCenter(stateLocations),
        zips: calculateCenter(zipLocations)
    };

    console.log(`Built locations database: ${state.locations.cities.length} cities, ${state.locations.states.length} states, ${state.locations.zips.length} ZIPs`);
}

/**
 * Render markers on the map
 */
function renderMarkers() {
    // Clear existing markers
    state.markerClusterGroup.clearLayers();

    // Create markers for filtered institutions
    state.filteredInstitutions.forEach(institution => {
        const marker = createMarker(institution);
        state.markerClusterGroup.addLayer(marker);
    });

    updateStatistics();
}

/**
 * Create a marker for an institution
 */
function createMarker(institution) {
    const color = getBahColor(institution.bah);
    const bahClass = getBahClass(institution.bah);

    // Create custom divIcon
    const icon = L.divIcon({
        className: 'custom-div-icon',
        html: `<div class="custom-marker ${bahClass}">$${formatNumber(institution.bah)}</div>`,
        iconSize: [null, null],
        iconAnchor: [null, null]
    });

    // Create marker
    const marker = L.marker([institution.lat, institution.lon], {
        icon: icon,
        institution: institution
    });

    // Create enhanced popup
    const popupContent = `
        <div class="space-y-3">
            <div>
                <h3 class="font-bold text-base text-gray-900 leading-tight mb-2">${escapeHtml(institution.name)}</h3>
            </div>
            <div class="space-y-1 text-sm text-gray-600">
                <div class="flex items-start gap-2">
                    <span class="font-medium text-gray-700">Location:</span>
                    <span>${escapeHtml(institution.city)}, ${escapeHtml(institution.state)}</span>
                </div>
                <div class="flex items-start gap-2">
                    <span class="font-medium text-gray-700">ZIP Code:</span>
                    <span>${escapeHtml(institution.zip)}</span>
                </div>
                <div class="flex items-start gap-2">
                    <span class="font-medium text-gray-700">Facility ID:</span>
                    <span>${escapeHtml(institution.id)}</span>
                </div>
            </div>
            <div class="pt-2 border-t border-gray-200">
                <div class="text-xs text-gray-500 mb-1">Monthly Housing Allowance</div>
                <div class="text-2xl font-bold text-blue-600">$${formatNumber(institution.bah)}</div>
            </div>
        </div>
    `;

    marker.bindPopup(popupContent, {
        maxWidth: 300,
        className: 'custom-popup'
    });

    return marker;
}

/**
 * Categorize institution by type and name
 */
function categorizeInstitution(institution) {
    const name = institution.name.toUpperCase();
    const type = institution.type.toUpperCase();

    // Employers/OJT
    if (type === 'OJT') {
        return 'employer';
    }

    // Flight Schools
    if (type === 'FLIGHT') {
        return 'flight';
    }

    // K-12 Schools
    if (name.includes('HIGH SCHOOL') ||
        name.includes('MIDDLE SCHOOL') ||
        name.includes('ELEMENTARY') ||
        name.includes('PRIMARY SCHOOL') ||
        name.includes('JUNIOR HIGH')) {
        return 'k12';
    }

    // Technical/Vocational
    if (name.includes('TECHNICAL') ||
        name.includes('VOCATIONAL') ||
        name.includes('TRADE SCHOOL') ||
        (name.includes('CAREER') && name.includes('CENTER'))) {
        return 'technical';
    }

    // Higher Education (default for remaining PUBLIC, PRIVATE, FOR PROFIT institutions)
    // This includes Universities, Colleges, Community Colleges, Institutes, Academies
    if (type === 'PUBLIC' || type === 'PRIVATE' || type === 'FOR PROFIT' ||
        type === 'FOREIGN' || type === 'CORRESPONDENCE') {
        return 'higherEd';
    }

    // Default fallback
    return 'higherEd';
}

/**
 * Check if institution should be displayed based on category filters
 */
function shouldDisplayInstitution(institution) {
    const category = categorizeInstitution(institution);

    switch (category) {
        case 'higherEd':
            return state.showHigherEd;
        case 'k12':
            return state.showK12;
        case 'technical':
            return state.showTechnical;
        case 'flight':
            return state.showFlight;
        case 'employer':
            return state.showEmployers;
        default:
            return true;
    }
}

/**
 * Get color based on BAH amount
 */
function getBahColor(bah) {
    if (bah >= 3500) return '#ef4444';
    if (bah >= 2500) return '#f97316';
    if (bah >= 1500) return '#eab308';
    return '#22c55e';
}

/**
 * Get CSS class based on BAH amount
 */
function getBahClass(bah) {
    if (bah >= 3500) return 'bah-veryhigh';
    if (bah >= 2500) return 'bah-high';
    if (bah >= 1500) return 'bah-medium';
    return 'bah-low';
}

/**
 * Setup event listeners
 */
function setupEventListeners() {
    // Toggle panel
    const toggleBtn = document.getElementById('toggle-panel');
    const panel = document.querySelector('.control-panel');

    toggleBtn.addEventListener('click', () => {
        panel.classList.toggle('collapsed');
    });

    // Category filters
    const higherEdCheckbox = document.getElementById('filter-higher-ed');
    const k12Checkbox = document.getElementById('filter-k12');
    const technicalCheckbox = document.getElementById('filter-technical');
    const flightCheckbox = document.getElementById('filter-flight');
    const employersCheckbox = document.getElementById('filter-employers');

    higherEdCheckbox.addEventListener('change', (e) => {
        state.showHigherEd = e.target.checked;
        filterInstitutions(true);  // Show loading
    });

    k12Checkbox.addEventListener('change', (e) => {
        state.showK12 = e.target.checked;
        filterInstitutions(true);  // Show loading
    });

    technicalCheckbox.addEventListener('change', (e) => {
        state.showTechnical = e.target.checked;
        filterInstitutions(true);  // Show loading
    });

    flightCheckbox.addEventListener('change', (e) => {
        state.showFlight = e.target.checked;
        filterInstitutions(true);  // Show loading
    });

    employersCheckbox.addEventListener('change', (e) => {
        state.showEmployers = e.target.checked;
        filterInstitutions(true);  // Show loading
    });

    // BAH range filters
    const minBahInput = document.getElementById('min-bah');
    const maxBahInput = document.getElementById('max-bah');
    const minBahText = document.getElementById('min-bah-text');
    const maxBahText = document.getElementById('max-bah-text');

    // Update from slider
    minBahInput.addEventListener('input', (e) => {
        state.minBAH = parseInt(e.target.value);
        minBahText.value = state.minBAH;

        // Ensure min doesn't exceed max
        if (state.minBAH > state.maxBAH) {
            maxBahInput.value = state.minBAH;
            maxBahText.value = state.minBAH;
            state.maxBAH = state.minBAH;
        }

        filterInstitutions();
    });

    maxBahInput.addEventListener('input', (e) => {
        state.maxBAH = parseInt(e.target.value);
        maxBahText.value = state.maxBAH;

        // Ensure max doesn't go below min
        if (state.maxBAH < state.minBAH) {
            minBahInput.value = state.maxBAH;
            minBahText.value = state.maxBAH;
            state.minBAH = state.maxBAH;
        }

        filterInstitutions();
    });

    // Update from text input
    minBahText.addEventListener('input', (e) => {
        let value = parseInt(e.target.value) || 0;
        value = Math.max(0, Math.min(value, parseInt(maxBahInput.max)));

        state.minBAH = value;
        minBahInput.value = value;

        // Ensure min doesn't exceed max
        if (state.minBAH > state.maxBAH) {
            maxBahInput.value = state.minBAH;
            maxBahText.value = state.minBAH;
            state.maxBAH = state.minBAH;
        }

        filterInstitutions();
    });

    maxBahText.addEventListener('input', (e) => {
        let value = parseInt(e.target.value) || 0;
        value = Math.max(0, Math.min(value, parseInt(maxBahInput.max)));

        state.maxBAH = value;
        maxBahInput.value = value;

        // Ensure max doesn't go below min
        if (state.maxBAH < state.minBAH) {
            minBahInput.value = state.maxBAH;
            minBahText.value = state.maxBAH;
            state.minBAH = state.maxBAH;
        }

        filterInstitutions();
    });

    // Reset filters
    document.getElementById('reset-filters').addEventListener('click', () => {
        const maxBahData = Math.max(...state.institutions.map(i => i.bah));

        // Reset BAH filters
        minBahInput.value = 0;
        maxBahInput.value = maxBahData;
        minBahText.value = 0;
        maxBahText.value = maxBahData;
        state.minBAH = 0;
        state.maxBAH = maxBahData;

        // Reset search
        document.getElementById('search-input').value = '';
        state.searchTerm = '';
        document.getElementById('search-results').innerHTML = '';

        // Reset category filters (all checked)
        higherEdCheckbox.checked = true;
        k12Checkbox.checked = true;
        technicalCheckbox.checked = true;
        flightCheckbox.checked = true;
        employersCheckbox.checked = true;
        state.showHigherEd = true;
        state.showK12 = true;
        state.showTechnical = true;
        state.showFlight = true;
        state.showEmployers = true;

        filterInstitutions();
    });

    // Search input
    const searchInput = document.getElementById('search-input');
    let searchTimeout;

    searchInput.addEventListener('input', (e) => {
        clearTimeout(searchTimeout);
        state.searchTerm = e.target.value.toLowerCase().trim();

        searchTimeout = setTimeout(() => {
            if (state.searchTerm.length >= 2) {
                showSearchResults();
            } else {
                document.getElementById('search-results').innerHTML = '';
                filterInstitutions();
            }
        }, 300);
    });
}

/**
 * Filter institutions based on current filters
 * @param {boolean} showLoadingIndicator - Whether to show loading during operation
 */
function filterInstitutions(showLoadingIndicator = false) {
    if (showLoadingIndicator) {
        showLoading();
        setLoadingMessage('Filtering institutions...');
    }

    // Use requestAnimationFrame to allow UI update before computation
    const performFilter = () => {
        state.filteredInstitutions = state.institutions.filter(institution => {
            // Category filter
            if (!shouldDisplayInstitution(institution)) {
                return false;
            }

            // BAH filter
            if (institution.bah < state.minBAH || institution.bah > state.maxBAH) {
                return false;
            }

            // Search filter
            if (state.searchTerm.length >= 2) {
                const searchableText = `${institution.name} ${institution.city} ${institution.state} ${institution.zip}`.toLowerCase();
                if (!searchableText.includes(state.searchTerm)) {
                    return false;
                }
            }

            return true;
        });

        renderMarkers();

        if (showLoadingIndicator) {
            // Ensure rendering completes before hiding loading
            requestAnimationFrame(() => {
                hideLoading();
            });
        }
    };

    if (showLoadingIndicator) {
        requestAnimationFrame(performFilter);
    } else {
        performFilter();
    }
}

/**
 * Show search results
 */
function showSearchResults() {
    const resultsContainer = document.getElementById('search-results');

    // Search for locations (cities, states, ZIPs)
    const locationMatches = [];

    // Search cities
    state.locations.cities.forEach(loc => {
        if (loc.searchText.includes(state.searchTerm)) {
            locationMatches.push(loc);
        }
    });

    // Search states
    state.locations.states.forEach(loc => {
        if (loc.searchText.includes(state.searchTerm)) {
            locationMatches.push(loc);
        }
    });

    // Search ZIPs
    state.locations.zips.forEach(loc => {
        if (loc.searchText.includes(state.searchTerm)) {
            locationMatches.push(loc);
        }
    });

    // Sort by relevance (exact match first, then by count)
    locationMatches.sort((a, b) => {
        const aExact = a.searchText === state.searchTerm ? 1 : 0;
        const bExact = b.searchText === state.searchTerm ? 1 : 0;
        if (aExact !== bExact) return bExact - aExact;
        return b.count - a.count;
    });

    // Filter institutions by search term
    const institutionMatches = state.institutions.filter(institution => {
        const searchableText = `${institution.name} ${institution.city} ${institution.state} ${institution.zip}`.toLowerCase();
        return searchableText.includes(state.searchTerm);
    }).slice(0, 5); // Limit to 5 institution results

    // Build results HTML
    let resultsHTML = '';

    // Show location results
    if (locationMatches.length > 0) {
        resultsHTML += '<div class="text-xs font-semibold text-gray-500 uppercase tracking-wide px-3 py-2">Locations</div>';
        resultsHTML += locationMatches.slice(0, 5).map(loc => `
            <div class="search-result-item location-result" data-lat="${loc.lat}" data-lon="${loc.lon}" data-type="${loc.type}">
                <div class="search-result-name">📍 ${escapeHtml(loc.name)}</div>
                <div class="search-result-location">${loc.count} institution${loc.count !== 1 ? 's' : ''}</div>
            </div>
        `).join('');
    }

    // Show institution results
    if (institutionMatches.length > 0) {
        if (locationMatches.length > 0) {
            resultsHTML += '<div class="text-xs font-semibold text-gray-500 uppercase tracking-wide px-3 py-2 mt-2">Institutions</div>';
        }
        resultsHTML += institutionMatches.map(institution => `
            <div class="search-result-item institution-result" data-id="${institution.id}" data-lat="${institution.lat}" data-lon="${institution.lon}">
                <div class="search-result-name">${escapeHtml(institution.name)}</div>
                <div class="search-result-location">${escapeHtml(institution.city)}, ${escapeHtml(institution.state)}</div>
                <div class="search-result-bah">BAH: $${formatNumber(institution.bah)}/month</div>
            </div>
        `).join('');
    }

    if (locationMatches.length === 0 && institutionMatches.length === 0) {
        resultsHTML = '<p class="px-3 py-2 text-gray-500 text-sm">No results found</p>';
    }

    resultsContainer.innerHTML = resultsHTML;

    // Add click listeners to location results
    resultsContainer.querySelectorAll('.location-result').forEach(item => {
        item.addEventListener('click', () => {
            const lat = parseFloat(item.dataset.lat);
            const lon = parseFloat(item.dataset.lon);
            const type = item.dataset.type;

            // Zoom level based on location type
            let zoom = 12;
            if (type === 'state') zoom = 7;
            else if (type === 'city') zoom = 12;
            else if (type === 'zip') zoom = 13;

            state.map.setView([lat, lon], zoom);

            // Clear search results
            document.getElementById('search-results').innerHTML = '';
            document.getElementById('search-input').value = '';
            state.searchTerm = '';

            // Apply current filters to show institutions in this location
            filterInstitutions();
        });
    });

    // Add click listeners to institution results
    resultsContainer.querySelectorAll('.institution-result').forEach(item => {
        item.addEventListener('click', () => {
            const lat = parseFloat(item.dataset.lat);
            const lon = parseFloat(item.dataset.lon);

            state.map.setView([lat, lon], 15);

            // Clear search
            document.getElementById('search-results').innerHTML = '';

            // Find and open the marker popup
            state.markerClusterGroup.eachLayer(layer => {
                if (layer.options.institution.id === item.dataset.id) {
                    layer.openPopup();
                }
            });
        });
    });
}

/**
 * Update statistics display
 */
function updateStatistics() {
    document.getElementById('visible-count').textContent = formatNumber(state.filteredInstitutions.length);
    document.getElementById('total-count').textContent = formatNumber(state.institutions.length);

    // Update category counts
    const higherEdCount = state.institutions.filter(inst => categorizeInstitution(inst) === 'higherEd').length;
    const k12Count = state.institutions.filter(inst => categorizeInstitution(inst) === 'k12').length;
    const technicalCount = state.institutions.filter(inst => categorizeInstitution(inst) === 'technical').length;
    const flightCount = state.institutions.filter(inst => categorizeInstitution(inst) === 'flight').length;
    const employersCount = state.institutions.filter(inst => categorizeInstitution(inst) === 'employer').length;

    document.getElementById('higher-ed-count').textContent = `(${formatNumber(higherEdCount)})`;
    document.getElementById('k12-count').textContent = `(${formatNumber(k12Count)})`;
    document.getElementById('technical-count').textContent = `(${formatNumber(technicalCount)})`;
    document.getElementById('flight-count').textContent = `(${formatNumber(flightCount)})`;
    document.getElementById('employers-count').textContent = `(${formatNumber(employersCount)})`;
}

/**
 * Format number with commas
 */
function formatNumber(num) {
    return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/**
 * Escape HTML to prevent XSS
 */
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Log initialization
console.log('GI Bill Housing Benefit Map initialized');
