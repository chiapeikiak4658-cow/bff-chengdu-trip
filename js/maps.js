(function (global) {
  'use strict';

  const BFF = (global.BFF = global.BFF || {});

  let googleLoaded = false;
  let googleLoading = false;
  let mapInstance = null;
  let markers = [];
  let directionsRenderer = null;
  let autocompleteInstance = null;
  let selectedPlaceMeta = null;

  function buildGoogleMapsUrl(item) {
    if (item.mapsUrl) return item.mapsUrl;
    if (typeof item.lat === 'number' && typeof item.lng === 'number') {
      return 'https://www.google.com/maps/search/?api=1&query=' + item.lat + ',' + item.lng;
    }
    const q = encodeURIComponent(item.address || item.location || item.activity || '成都');
    return 'https://www.google.com/maps/search/?api=1&query=' + q;
  }

  function buildAmapUrl(item) {
    const name = encodeURIComponent(item.location || item.activity || '成都');
    if (typeof item.lat === 'number' && typeof item.lng === 'number') {
      return 'https://uri.amap.com/marker?position=' + item.lng + ',' + item.lat + '&name=' + name;
    }
    const q = encodeURIComponent(item.address || item.location || item.activity || '成都');
    return 'https://uri.amap.com/search?keyword=' + q;
  }

  function buildDayGoogleRouteUrl(items) {
    const locs = (items || []).filter(function (it) {
      return it.location || it.address || (typeof it.lat === 'number' && typeof it.lng === 'number');
    });
    if (locs.length === 0) {
      return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('成都 九寨沟');
    }
    if (locs.length === 1) {
      return buildGoogleMapsUrl(locs[0]);
    }
    function pointStr(it) {
      if (typeof it.lat === 'number' && typeof it.lng === 'number') {
        return it.lat + ',' + it.lng;
      }
      return it.address || it.location;
    }
    const origin = encodeURIComponent(pointStr(locs[0]));
    const destination = encodeURIComponent(pointStr(locs[locs.length - 1]));
    let url = 'https://www.google.com/maps/dir/?api=1&origin=' + origin + '&destination=' + destination;
    if (locs.length > 2) {
      const waypoints = locs
        .slice(1, -1)
        .map(function (it) { return encodeURIComponent(pointStr(it)); })
        .join('|');
      url += '&waypoints=' + waypoints;
    }
    return url;
  }

  function buildDayAmapUrl(items) {
    const locs = (items || []).filter(function (it) {
      return it.location || it.address;
    });
    if (locs.length === 0) {
      return 'https://uri.amap.com/search?keyword=' + encodeURIComponent('九寨沟') + '&city=四川';
    }
    return buildAmapUrl(locs[0]);
  }

  function loadGoogleMapsApi(apiKey, onReady) {
    if (!apiKey) return;
    if (googleLoaded && global.google && global.google.maps) {
      if (onReady) onReady();
      return;
    }
    if (googleLoading) return;
    googleLoading = true;

    const cbName = '__bffGoogleMapsReady';
    global[cbName] = function () {
      googleLoaded = true;
      googleLoading = false;
      if (onReady) onReady();
    };

    const script = document.createElement('script');
    script.src =
      'https://maps.googleapis.com/maps/api/js?key=' +
      encodeURIComponent(apiKey) +
      '&libraries=places&language=zh-CN&callback=' +
      cbName;
    script.async = true;
    script.defer = true;
    script.onerror = function () {
      googleLoading = false;
      googleLoaded = false;
    };
    document.head.appendChild(script);
  }

  function attachAutocomplete(inputEl) {
    if (!inputEl || !global.google || !global.google.maps || !global.google.maps.places) {
      return;
    }
    if (autocompleteInstance) return;

    autocompleteInstance = new global.google.maps.places.Autocomplete(inputEl, {
      fields: ['name', 'formatted_address', 'geometry', 'url']
    });

    autocompleteInstance.addListener('place_changed', function () {
      const place = autocompleteInstance.getPlace();
      if (!place) return;
      selectedPlaceMeta = {
        location: place.name || inputEl.value,
        address: place.formatted_address || '',
        lat: place.geometry && place.geometry.location ? place.geometry.location.lat() : null,
        lng: place.geometry && place.geometry.location ? place.geometry.location.lng() : null,
        mapsUrl: place.url || ''
      };
      if (place.name) {
        inputEl.value = place.name;
      }
    });
  }

  function consumeSelectedPlaceMeta() {
    const meta = selectedPlaceMeta;
    selectedPlaceMeta = null;
    return meta;
  }

  function clearSelectedPlaceMeta() {
    selectedPlaceMeta = null;
  }

  function renderDayMap(containerEl, fallbackEl, items) {
    if (!containerEl) return;
    const canUseGoogle = googleLoaded && global.google && global.google.maps;
    const geoItems = (items || []).filter(function (it) {
      return typeof it.lat === 'number' && typeof it.lng === 'number';
    });

    if (!canUseGoogle || geoItems.length === 0) {
      containerEl.classList.remove('active');
      if (fallbackEl) fallbackEl.style.display = 'flex';
      return;
    }

    if (fallbackEl) fallbackEl.style.display = 'none';
    containerEl.classList.add('active');

    if (!mapInstance) {
      mapInstance = new global.google.maps.Map(containerEl, {
        center: { lat: geoItems[0].lat, lng: geoItems[0].lng },
        zoom: 12,
        mapTypeControl: false,
        streetViewControl: false
      });
    }

    markers.forEach(function (m) { m.setMap(null); });
    markers = [];
    if (directionsRenderer) {
      directionsRenderer.setMap(null);
      directionsRenderer = null;
    }

    const bounds = new global.google.maps.LatLngBounds();
    const infoWindow = new global.google.maps.InfoWindow();

    geoItems.forEach(function (it, idx) {
      const pos = { lat: it.lat, lng: it.lng };
      const marker = new global.google.maps.Marker({
        position: pos,
        map: mapInstance,
        label: String(idx + 1),
        title: it.location || it.activity
      });
      marker.addListener('click', function () {
        infoWindow.setContent(
          '<div style="font-size:13px;max-width:220px">' +
            '<strong>' + (it.time || '') + ' ' + (it.activity || '') + '</strong><br>' +
            '<span>' + (it.location || '') + '</span>' +
            (it.address ? '<div style="color:#666;font-size:11px;margin-top:2px">' + it.address + '</div>' : '') +
            '<div style="margin-top:6px"><a target="_blank" rel="noopener" href="' + buildGoogleMapsUrl(it) + '">Google Maps 导航</a> · <a target="_blank" rel="noopener" href="' + buildAmapUrl(it) + '">高德地图</a></div>' +
          '</div>'
        );
        infoWindow.open(mapInstance, marker);
      });
      markers.push(marker);
      bounds.extend(pos);
    });

    if (geoItems.length === 1) {
      mapInstance.setCenter({ lat: geoItems[0].lat, lng: geoItems[0].lng });
      mapInstance.setZoom(14);
    } else {
      mapInstance.fitBounds(bounds);
      // 尝试渲染多点路线
      const ds = new global.google.maps.DirectionsService();
      directionsRenderer = new global.google.maps.DirectionsRenderer({
        map: mapInstance,
        suppressMarkers: true
      });
      ds.route(
        {
          origin: { lat: geoItems[0].lat, lng: geoItems[0].lng },
          destination: { lat: geoItems[geoItems.length - 1].lat, lng: geoItems[geoItems.length - 1].lng },
          waypoints: geoItems.slice(1, -1).map(function (it) {
            return { location: { lat: it.lat, lng: it.lng }, stopover: true };
          }),
          travelMode: global.google.maps.TravelMode.DRIVING
        },
        function (result, status) {
          if (status === 'OK' && directionsRenderer) {
            directionsRenderer.setDirections(result);
          }
        }
      );
    }
  }

  BFF.maps = {
    loadGoogleMapsApi: loadGoogleMapsApi,
    attachAutocomplete: attachAutocomplete,
    consumeSelectedPlaceMeta: consumeSelectedPlaceMeta,
    clearSelectedPlaceMeta: clearSelectedPlaceMeta,
    renderDayMap: renderDayMap,
    buildGoogleMapsUrl: buildGoogleMapsUrl,
    buildAmapUrl: buildAmapUrl,
    buildDayGoogleRouteUrl: buildDayGoogleRouteUrl,
    buildDayAmapUrl: buildDayAmapUrl,
    isGoogleLoaded: function () { return googleLoaded; }
  };
})(window);
