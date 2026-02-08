#!/usr/bin/env python3
"""
GI Bill Data Parser
Extracts institution data from VA GI Bill Comparison Tool Excel XML files
and generates a JSON file for the web application.
"""

import xml.etree.ElementTree as ET
import json
import os
from pathlib import Path

# Define paths
EXCEL_EXTRACT_DIR = Path(__file__).parent / "excel_extract"
SHARED_STRINGS_PATH = EXCEL_EXTRACT_DIR / "xl" / "sharedStrings.xml"
SHEET3_PATH = EXCEL_EXTRACT_DIR / "xl" / "worksheets" / "sheet3.xml"
OUTPUT_PATH = Path(__file__).parent / "institutions.json"

# XML namespaces
NS = {
    'main': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
}

def parse_shared_strings():
    """Parse sharedStrings.xml and return a list of string values."""
    print("Parsing shared strings...")
    tree = ET.parse(SHARED_STRINGS_PATH)
    root = tree.getroot()

    strings = []
    # Each string is in a <si> (string item) element
    for si in root.findall('.//main:si', NS):
        # Get the text from <t> (text) element
        t = si.find('.//main:t', NS)
        if t is not None and t.text:
            strings.append(t.text)
        else:
            strings.append('')  # Handle empty strings

    print(f"  Found {len(strings)} shared strings")
    return strings

def get_cell_value(cell, strings):
    """Extract value from a cell element."""
    v = cell.find('main:v', NS)
    if v is None or v.text is None:
        return None

    # Check if it's a string reference
    cell_type = cell.get('t')
    if cell_type == 's':  # String type
        try:
            index = int(v.text)
            return strings[index] if index < len(strings) else None
        except (ValueError, IndexError):
            return None
    elif cell_type == 'b':  # Boolean type
        return v.text == '1'
    else:  # Numeric type
        try:
            # Try to parse as float, then int if it's a whole number
            value = float(v.text)
            return int(value) if value.is_integer() else value
        except ValueError:
            return v.text

def get_state_lat_range(state):
    """Get approximate latitude range for a state."""
    state_ranges = {
        'AL': (30.2, 35.0), 'AK': (51.0, 71.5), 'AZ': (31.3, 37.0), 'AR': (33.0, 36.5),
        'CA': (32.5, 42.0), 'CO': (37.0, 41.0), 'CT': (41.0, 42.1), 'DE': (38.5, 39.9),
        'FL': (24.5, 31.0), 'GA': (30.4, 35.0), 'HI': (18.9, 22.2), 'ID': (42.0, 49.0),
        'IL': (37.0, 42.5), 'IN': (37.8, 41.8), 'IA': (40.4, 43.5), 'KS': (37.0, 40.0),
        'KY': (36.5, 39.2), 'LA': (29.0, 33.0), 'ME': (43.1, 47.5), 'MD': (38.0, 39.7),
        'MA': (41.2, 42.9), 'MI': (41.7, 48.3), 'MN': (43.5, 49.4), 'MS': (30.2, 35.0),
        'MO': (36.0, 40.6), 'MT': (45.0, 49.0), 'NE': (40.0, 43.0), 'NV': (35.0, 42.0),
        'NH': (42.7, 45.3), 'NJ': (38.9, 41.4), 'NM': (31.3, 37.0), 'NY': (40.5, 45.0),
        'NC': (33.8, 36.6), 'ND': (45.9, 49.0), 'OH': (38.4, 42.0), 'OK': (33.6, 37.0),
        'OR': (42.0, 46.3), 'PA': (39.7, 42.3), 'RI': (41.1, 42.0), 'SC': (32.0, 35.2),
        'SD': (42.5, 45.9), 'TN': (35.0, 36.7), 'TX': (25.8, 36.5), 'UT': (37.0, 42.0),
        'VT': (42.7, 45.0), 'VA': (36.5, 39.5), 'WA': (45.5, 49.0), 'WV': (37.2, 40.6),
        'WI': (42.5, 47.1), 'WY': (41.0, 45.0), 'DC': (38.8, 39.0)
    }
    return state_ranges.get(state)

def parse_institutions(strings):
    """Parse sheet3.xml and extract institution data."""
    print("Parsing institutions...")

    # Use iterparse for memory efficiency with large files
    institutions = []
    approved_count = 0
    skipped_count = 0
    coord_warnings = 0
    row_num = 0

    context = ET.iterparse(SHEET3_PATH, events=('end',))

    for event, elem in context:
        if elem.tag == f'{{{NS["main"]}}}row':
            row_num += 1

            # Skip header row
            if row_num == 1:
                elem.clear()
                continue

            # Parse row cells
            cells = {}
            for cell in elem.findall('main:c', NS):
                cell_ref = cell.get('r')
                if cell_ref:
                    # Extract column letter(s)
                    col = ''.join(filter(str.isalpha, cell_ref))
                    cells[col] = get_cell_value(cell, strings)

            # Check if approved (Column H must be True)
            if not cells.get('H'):
                skipped_count += 1
                elem.clear()
                continue

            # Extract required fields
            facility_code = cells.get('A')
            institution = cells.get('B')
            city = cells.get('C')
            state = cells.get('D')
            zip_code = cells.get('E')
            institution_type = cells.get('G')  # Type: School, OJT, etc.
            bah = cells.get('K')
            latitude = cells.get('CU')
            longitude = cells.get('CV')

            # Validate required fields
            if not all([facility_code, institution, latitude, longitude, bah]):
                skipped_count += 1
                elem.clear()
                continue

            # Validate numeric fields
            try:
                lat = float(latitude)
                lon = float(longitude)
                bah_value = int(bah) if isinstance(bah, (int, float)) else int(float(bah))

                # Basic coordinate validation
                if not (-90 <= lat <= 90 and -180 <= lon <= 180):
                    skipped_count += 1
                    elem.clear()
                    continue

                # BAH should be positive
                if bah_value <= 0:
                    skipped_count += 1
                    elem.clear()
                    continue

            except (ValueError, TypeError):
                skipped_count += 1
                elem.clear()
                continue

            # Check if coordinates match state
            coord_warning = False
            state_range = get_state_lat_range(state)
            if state_range:
                min_lat, max_lat = state_range
                if not (min_lat <= lat <= max_lat):
                    coord_warning = True
                    coord_warnings += 1

            # Create institution object
            institution_data = {
                'id': str(facility_code),
                'name': institution,
                'city': city or 'Unknown',
                'state': state or 'Unknown',
                'zip': zip_code or 'Unknown',
                'type': institution_type or 'Unknown',
                'bah': bah_value,
                'lat': round(lat, 6),  # Round to 6 decimal places for precision
                'lon': round(lon, 6),
                'coord_warning': coord_warning
            }

            institutions.append(institution_data)
            approved_count += 1

            # Progress indicator every 10,000 rows
            if approved_count % 10000 == 0:
                print(f"  Processed {approved_count} approved institutions...")

            # Clear element to free memory
            elem.clear()

    print(f"  Total approved institutions: {approved_count}")
    print(f"  Skipped records: {skipped_count}")
    print(f"  Coordinate warnings: {coord_warnings}")
    return institutions

def write_json(institutions):
    """Write institutions data to JSON file."""
    print(f"Writing JSON to {OUTPUT_PATH}...")

    # Sort by BAH descending for better initial display
    institutions.sort(key=lambda x: x['bah'], reverse=True)

    with open(OUTPUT_PATH, 'w', encoding='utf-8') as f:
        json.dump(institutions, f, indent=2, ensure_ascii=False)

    # Get file size
    file_size_mb = OUTPUT_PATH.stat().st_size / (1024 * 1024)
    print(f"  JSON file created: {file_size_mb:.2f} MB")

    # Print statistics
    bah_values = [inst['bah'] for inst in institutions]
    print(f"\nStatistics:")
    print(f"  Total institutions: {len(institutions)}")
    print(f"  BAH Range: ${min(bah_values):,} - ${max(bah_values):,}")
    print(f"  Average BAH: ${sum(bah_values) // len(bah_values):,}")

def main():
    """Main execution function."""
    print("=" * 70)
    print("GI Bill Data Parser")
    print("=" * 70)

    # Verify input files exist
    if not SHARED_STRINGS_PATH.exists():
        print(f"Error: {SHARED_STRINGS_PATH} not found")
        return 1

    if not SHEET3_PATH.exists():
        print(f"Error: {SHEET3_PATH} not found")
        return 1

    try:
        # Parse shared strings
        strings = parse_shared_strings()

        # Parse institutions
        institutions = parse_institutions(strings)

        if not institutions:
            print("Error: No institutions found")
            return 1

        # Write to JSON
        write_json(institutions)

        print("\n" + "=" * 70)
        print("SUCCESS! institutions.json created")
        print("=" * 70)
        return 0

    except Exception as e:
        print(f"\nError: {e}")
        import traceback
        traceback.print_exc()
        return 1

if __name__ == '__main__':
    exit(main())
