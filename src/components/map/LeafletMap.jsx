import { useEffect } from 'react';
import { MapContainer, TileLayer, useMap, ScaleControl } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { MAP_CENTER, MAP_ZOOM } from '../../utils/constants';

// Shared Leaflet setup: OpenStreetMap tiles (with attribution), auto-fit and resize handling.
function FitToPoints({ points }) {
  const map = useMap();
  const signature = points.map((p) => p.join(',')).join('|');
  useEffect(() => {
    if (!points.length) return;
    if (points.length === 1) map.setView(points[0], 14, { animate: false });
    else map.fitBounds(points, { padding: [36, 36], maxZoom: 15, animate: false });
  }, [signature, map]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

function KeepSized() {
  const map = useMap();
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  return null;
}

export default function LeafletMap({ fitPoints = [], size = 'regular', label, children }) {
  return (
    <div className={`map-frame map-frame--${size}`} role="region" aria-label={label}>
      <MapContainer center={MAP_CENTER} zoom={MAP_ZOOM} zoomSnap={0.5} className="map-canvas">
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors · routing by <a href="https://routing.openstreetmap.de/about.html">FOSSGIS</a>'
          maxZoom={19}
        />
        <ScaleControl imperial={false} />
        <FitToPoints points={fitPoints} />
        <KeepSized />
        {children}
      </MapContainer>
    </div>
  );
}
