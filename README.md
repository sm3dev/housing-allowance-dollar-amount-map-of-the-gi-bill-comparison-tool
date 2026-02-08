# GI Bill Housing Benefit Map

An interactive map application that visualizes VA GI Bill housing allowances (BAH - Basic Allowance for Housing) for approved institutions across the United States. Dollar amounts are displayed directly on map markers, allowing users to quickly compare benefits across geographic regions.

![Screenshot](screenshot.png)

## Features

- **Interactive Map**: Full-screen map with zoom, pan, and marker clustering
- **Visual BAH Display**: Dollar amounts visible directly on map markers
- **Color-Coded Markers**: Quick visual indication of BAH ranges
  - Green: $0 - $1,500/month
  - Yellow: $1,500 - $2,500/month
  - Orange: $2,500 - $3,500/month
  - Red: $3,500+/month
- **Smart Clustering**: Aggregate views in dense areas with average BAH displayed
- **Institution Type Filter**: Toggle between Schools and Employers/OJT programs
- **Real-Time BAH Filtering**: Slider and text input for precise BAH ranges
- **Location-Based Search**: Search by city, state, or ZIP code to zoom to specific areas
- **Institution Search**: Find specific schools or employers by name
- **Modern UI**: Built with Tailwind CSS for a clean, professional look
- **Mobile Responsive**: Works seamlessly on all devices
- **Fast Performance**: Efficiently handles 30,000+ institutions
- **Data Validation**: Automatically excludes institutions with coordinate mismatches

## Data Source

Data is from the VA GI Bill Comparison Tool (2024), containing information about approved educational institutions and their housing allowance amounts.

**Dataset Statistics:**
- Total approved institutions: 31,596
  - Schools: 12,497 (Public, Private, For Profit, Flight, Correspondence, Foreign)
  - Employers/OJT: 19,099
- Displayed on map: 30,974 (622 excluded due to coordinate mismatches)
- BAH Range: $1,242 - $5,196/month
- Average BAH: $2,352/month

## Quick Start

### Prerequisites

- Python 3.x (for data extraction and local server)
- Modern web browser (Chrome, Firefox, Safari, Edge)

### Installation

1. **Clone or download this repository**

2. **Extract data** (if not already done):
   ```bash
   python3 parse_gi_bill_data.py
   ```

   This parses the Excel data and generates `institutions.json`.

3. **Start local server**:
   ```bash
   python3 -m http.server 8000
   ```

4. **Open in browser**:
   - Navigate to `http://localhost:8000`
   - The map should load with all institutions displayed

## Project Structure

```
GI Bill Comparison Tool Allowance Amount Map/
├── index.html              # Main HTML page
├── styles.css              # Styles and responsive design
├── app.js                  # Application logic
├── institutions.json       # Processed institution data (3.7 MB)
├── parse_gi_bill_data.py   # Data extraction script
├── ComparisonToolData.xlsx # Original VA data
├── excel_extract/          # Extracted Excel XML files
└── README.md               # This file
```

## Usage Guide

### Viewing Institutions

- **Zoom**: Use mouse wheel or +/- buttons
- **Pan**: Click and drag the map
- **Click Marker**: View detailed information about an institution
- **Click Cluster**: Zoom into clustered area

### Filtering

1. **By Institution Type**:
   - Check/uncheck "Schools" to show/hide educational institutions
   - Check/uncheck "Employers/OJT" to show/hide on-the-job training programs
   - Both can be selected simultaneously
   - Schools are shown by default

2. **By BAH Amount**:
   - Use the Min/Max sliders OR type exact amounts
   - Sliders and text inputs sync automatically
   - Map updates in real-time

3. **By Location** (Enhanced Search):
   - **Cities**: Type "Las Vegas" → Click to zoom to city
   - **States**: Type "NV" or "Nevada" → Click to see entire state
   - **ZIP Codes**: Type "89101" → Click to zoom to specific area
   - Location results show in blue with institution count

4. **By Institution Name**:
   - Type specific institution name in search box
   - Institution results show in white with BAH amount
   - Click to zoom directly to that institution

5. **Reset Filters**:
   - Click "Reset Filters" button to clear all filters and return to defaults

### Control Panel

- **Toggle**: Click the menu button (☰) to show/hide the control panel
- **Statistics**: View total institutions and currently visible count
- **Legend**: Reference for marker color meanings

## Technical Details

### Technology Stack

- **Mapping**: Leaflet.js 1.9.4 (free, open source)
- **Map Tiles**: OpenStreetMap (free, open source)
- **Clustering**: Leaflet.markercluster 1.5.3
- **Data Format**: JSON
- **No Backend**: Pure static files (HTML/CSS/JS)
- **No API Keys**: Completely free to use

### Data Processing

The `parse_gi_bill_data.py` script:
1. Parses the Excel XML format
2. Extracts institution data from the Comparison_Tool_Data_Full sheet
3. Filters for approved institutions with valid coordinates and BAH values
4. Outputs clean JSON for web consumption

**Columns extracted:**
- Facility Code (Column A)
- Institution Name (Column B)
- City (Column C)
- State (Column D)
- ZIP Code (Column E)
- BAH Amount (Column K)
- Latitude (Column CU)
- Longitude (Column CV)
- Approved Status (Column CW)

### Performance Optimizations

- **Marker Clustering**: Groups nearby institutions to improve rendering
- **Lazy Loading**: Only renders visible markers in viewport
- **Efficient Filtering**: Client-side filtering with minimal DOM updates
- **JSON Compression**: Data sorted by BAH for better compression

## Browser Compatibility

- Chrome 90+
- Firefox 88+
- Safari 14+
- Edge 90+
- Mobile browsers (iOS Safari, Chrome Mobile)

## Deployment Options

### Option 1: Static Hosting (Recommended)

Host the files on any static hosting service:
- **GitHub Pages**: Free, automatic deployment from repository
- **Netlify**: Free tier with instant deployment
- **Vercel**: Free tier with excellent performance
- **AWS S3 + CloudFront**: Pay-as-you-go static hosting

Simply upload these files:
- `index.html`
- `styles.css`
- `app.js`
- `institutions.json`

### Option 2: Local Development

Use Python's built-in server:
```bash
python3 -m http.server 8000
```

Or use Node.js http-server:
```bash
npx http-server -p 8000
```

## Customization

### Modify BAH Color Ranges

Edit the `getBahColor()` and `getBahClass()` functions in `app.js`:

```javascript
function getBahColor(bah) {
    if (bah >= 3500) return '#ef4444';  // Red
    if (bah >= 2500) return '#f97316';  // Orange
    if (bah >= 1500) return '#eab308';  // Yellow
    return '#22c55e';                   // Green
}
```

### Change Map Center/Zoom

Edit the `initializeMap()` function in `app.js`:

```javascript
state.map = L.map('map', {
    center: [39.8283, -98.5795],  // Latitude, Longitude
    zoom: 5,                       // Zoom level (3-18)
    minZoom: 3,
    maxZoom: 18
});
```

### Update Data

To refresh with new VA data:
1. Download updated ComparisonToolData.xlsx from VA
2. Replace the existing file
3. Re-run: `python3 parse_gi_bill_data.py`
4. Reload the web application

## Troubleshooting

### Map Not Loading

- Check browser console for errors (F12)
- Verify all files are in the same directory
- Ensure `institutions.json` exists and is valid JSON
- Check that local server is running

### No Markers Appearing

- Verify `institutions.json` has data (should be ~3.7 MB)
- Check browser console for loading errors
- Try clearing browser cache
- Ensure JavaScript is enabled

### Search Not Working

- Search requires at least 2 characters
- Try broader search terms
- Check that institution names match expected format

### Performance Issues

- Marker clustering should handle performance automatically
- If slow, check browser console for memory warnings
- Try closing other browser tabs
- Clear browser cache and reload

## Future Enhancements

Potential features for future versions:
- Export filtered results to CSV
- Compare multiple institutions side-by-side
- Save favorite institutions
- Historical BAH data trends
- State/region summary statistics
- Integration with GI Bill calculator

## Deployment to GitHub

### Initial Setup

1. **Initialize Git Repository** (if not already done):
   ```bash
   git init
   git add .
   git commit -m "Initial commit: GI Bill Housing Benefit Map"
   ```

2. **Create GitHub Repository**:
   - Go to [GitHub.com](https://github.com) and create a new repository
   - Name it (e.g., "gi-bill-housing-map")
   - Don't initialize with README (you already have one)

3. **Push to GitHub**:
   ```bash
   git remote add origin https://github.com/YOUR-USERNAME/YOUR-REPO-NAME.git
   git branch -M main
   git push -u origin main
   ```

### GitHub Pages Deployment

To make your map publicly accessible:

1. Go to your repository on GitHub
2. Click **Settings** → **Pages**
3. Under "Source", select **main** branch
4. Click **Save**
5. Your map will be live at: `https://YOUR-USERNAME.github.io/YOUR-REPO-NAME/`

**Note**: The `institutions.json` file is ~7.8MB. GitHub has a 100MB file limit, so this is fine. If you want to reduce the size, you can:
- Host the JSON file on a CDN
- Compress it with gzip
- Split it into multiple smaller files by region

### Updating Data

To refresh with new VA data:

1. Download updated `ComparisonToolData.xlsx` from VA
2. Run: `python3 parse_gi_bill_data.py`
3. Commit and push:
   ```bash
   git add institutions.json
   git commit -m "Update institution data"
   git push
   ```

## Project Structure

```
├── index.html              # Main application page
├── styles.css              # Tailwind-based styling + custom marker styles
├── app.js                  # Application logic and map controls
├── institutions.json       # Processed institution data (7.8MB)
├── parse_gi_bill_data.py   # Data extraction script
├── README.md               # This file
└── .gitignore              # Git ignore rules
```

## License

This project is open source and available for educational and non-commercial use. The underlying data is provided by the U.S. Department of Veterans Affairs.

## Credits

- **Map Library**: [Leaflet.js](https://leafletjs.com/)
- **Map Tiles**: [OpenStreetMap](https://www.openstreetmap.org/)
- **Marker Clustering**: [Leaflet.markercluster](https://github.com/Leaflet/Leaflet.markercluster)
- **Styling**: [Tailwind CSS](https://tailwindcss.com/)
- **Data Source**: [VA GI Bill Comparison Tool](https://www.va.gov/education/gi-bill-comparison-tool/)

## Contact

For questions, issues, or contributions, please open an issue on the project repository.

---

**Note**: Housing allowance amounts are subject to change. Always verify current rates with the official VA GI Bill Comparison Tool before making educational decisions.
