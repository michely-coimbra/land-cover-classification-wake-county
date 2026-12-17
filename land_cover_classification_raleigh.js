// =====================================================================
// Land Cover Classification of Raleigh, NC, with Random Forest
// Author: Michely Coimbra
// Course project: GIS 512: Introduction to Environmental Remote Sensing, NC State University
// =====================================================================
//
// GOAL
// Classify a summer Landsat 8 image of the Raleigh area into forest,
// water, urban, and agriculture, and measure the map's accuracy with an
// independent set of validation points.
//
// DATA
// - Landsat 8 Collection 2, Level 2 surface reflectance (LANDSAT/LC08/C02/T1_L2)
// - Training and validation points digitized by hand (30 per class each)
//
// METHOD (summary)
// 1. Choose the least cloudy summer image; mask clouds and shadows.
// 2. Convert to surface reflectance and add NDVI.
// 3. Train a Random Forest classifier on the training points.
// 4. Classify the image and assess accuracy with separate validation points.
//
// ---------------------------------------------------------------------
// TRAINING AND VALIDATION POINTS
// This script uses 8 point layers drawn by hand in the Code Editor:
//   pt_forest, pt_water, pt_urban, pt_agriculture          (training)
//   val_forest, val_water, val_urban, val_agriculture      (validation)
// Each point has a property "LandCover":
//   0 = Forest, 1 = Water, 2 = Urban, 3 = Agriculture
//
// To let other people run this script, save the points as Earth Engine
// assets: uncomment the two Export lines in step 5, run them from the
// Tasks tab, share the assets as public, and then load them with
// ee.FeatureCollection('projects/YOUR-PROJECT/assets/raleigh_training_points').
// ---------------------------------------------------------------------


// ---------------------------------------------------------------------
// 1. Area of interest
// ---------------------------------------------------------------------
var pt_raleigh = ee.Geometry.Point([-78.6382, 35.7796]);

// Wake County, NC: the map is clipped to the area the training points represent
var tb_wake = ee.FeatureCollection('TIGER/2018/Counties')
  .filter(ee.Filter.and(
    ee.Filter.eq('STATEFP', '37'),   // North Carolina
    ee.Filter.eq('NAME', 'Wake')
  ));
Map.centerObject(tb_wake, 10);

var CLASS_NAMES = ['Forest', 'Water', 'Urban', 'Agriculture'];
var CLASS_COLORS = ['1b7837', '2166ac', '969696', 'fee08b'];


// ---------------------------------------------------------------------
// 2. Landsat 8 image: least cloudy summer scene
// ---------------------------------------------------------------------
var im_raw = ee.ImageCollection('LANDSAT/LC08/C02/T1_L2')
  .filterBounds(pt_raleigh)
  .filter(ee.Filter.calendarRange(6, 8, 'month'))
  .sort('CLOUD_COVER')
  .first();

print('Image date:', ee.Date(im_raw.get('system:time_start')).format('YYYY-MM-dd'));
print('Scene cloud cover (%):', im_raw.get('CLOUD_COVER'));


// ---------------------------------------------------------------------
// 3. Cloud mask + convert to surface reflectance
// ---------------------------------------------------------------------
// Collection 2 Level 2 bands are stored as integers. They must be scaled
// (x 0.0000275, - 0.2) to get reflectance before calculating NDVI.
var MaskAndScale = function(im){
  var qa = im.select('QA_PIXEL');
  var clear = qa.bitwiseAnd(1 << 1).eq(0)        // dilated cloud
    .and(qa.bitwiseAnd(1 << 3).eq(0))             // cloud
    .and(qa.bitwiseAnd(1 << 4).eq(0));            // cloud shadow
  return im.select(['SR_B2', 'SR_B3', 'SR_B4', 'SR_B5', 'SR_B6', 'SR_B7'])
    .multiply(0.0000275).add(-0.2)
    .updateMask(clear);
};

var im_raleigh = MaskAndScale(im_raw);

Map.addLayer(im_raleigh.clip(tb_wake),
  {bands: ['SR_B4', 'SR_B3', 'SR_B2'], min: 0, max: 0.3},
  'Landsat 8 true color', false);


// ---------------------------------------------------------------------
// 4. NDVI
// ---------------------------------------------------------------------
var ndvi = im_raleigh.normalizedDifference(['SR_B5', 'SR_B4']).rename('NDVI');
im_raleigh = im_raleigh.addBands(ndvi);

Map.addLayer(ndvi, {min: -0.2, max: 0.9, palette: ['blue', 'white', 'green']}, 'NDVI', false);


// ---------------------------------------------------------------------
// 5. Training data
// ---------------------------------------------------------------------
var fc_classes = pt_forest
  .merge(pt_water)
  .merge(pt_urban)
  .merge(pt_agriculture);

var fc_validation_pts = val_forest
  .merge(val_water)
  .merge(val_urban)
  .merge(val_agriculture);

Map.addLayer(fc_classes, {color: 'black'}, 'Training points', false);
Map.addLayer(fc_validation_pts, {color: 'white'}, 'Validation points', false);

// Uncomment to save the points as assets (see the note at the top):
// Export.table.toAsset({collection: fc_classes,
//   description: 'raleigh_training_points', assetId: 'raleigh_training_points'});
// Export.table.toAsset({collection: fc_validation_pts,
//   description: 'raleigh_validation_points', assetId: 'raleigh_validation_points'});

// Extract band values at the training points
var fc_training = im_raleigh.sampleRegions({
  collection: fc_classes,
  properties: ['LandCover'],
  scale: 30
});

print('Training samples:', fc_training.size());


// ---------------------------------------------------------------------
// 6. Random Forest classifier
// ---------------------------------------------------------------------
var classifier = ee.Classifier.smileRandomForest({
  numberOfTrees: 100,
  seed: 42            // fixed seed, so results are repeatable
}).train({
  features: fc_training,
  classProperty: 'LandCover',
  inputProperties: im_raleigh.bandNames()
});

// Which bands mattered most to the classifier
var importance = ee.Dictionary(classifier.explain().get('importance'));
print('Band importance:', importance);


// ---------------------------------------------------------------------
// 7. Classify and map
// ---------------------------------------------------------------------
var classified = im_raleigh.classify(classifier);

Map.addLayer(classified.clip(tb_wake), {min: 0, max: 3, palette: CLASS_COLORS},
  'Land cover classification, Wake County');
Map.addLayer(ee.Image().paint(tb_wake, 0, 2), {palette: ['black']}, 'Wake County boundary');

// Legend
var legend = ui.Panel({style: {position: 'bottom-left', padding: '8px 12px'}});
legend.add(ui.Label('Land cover', {fontWeight: 'bold', margin: '0 0 6px 0'}));
CLASS_NAMES.forEach(function(name, i){
  legend.add(ui.Panel([
    ui.Label('', {backgroundColor: '#' + CLASS_COLORS[i], padding: '8px', margin: '0 6px 4px 0'}),
    ui.Label(name, {margin: '0 0 4px 0'})
  ], ui.Panel.Layout.Flow('horizontal')));
});
Map.add(legend);


// ---------------------------------------------------------------------
// 8. Accuracy assessment with independent validation points
// ---------------------------------------------------------------------
var fc_validation = classified.sampleRegions({
  collection: fc_validation_pts,
  properties: ['LandCover'],
  scale: 30
});

var confusionMatrix = fc_validation.errorMatrix('LandCover', 'classification');

print('Classes: 0 = Forest, 1 = Water, 2 = Urban, 3 = Agriculture');
print('Confusion matrix (rows = actual, columns = predicted):', confusionMatrix);
print('Overall accuracy:', confusionMatrix.accuracy());
print('Kappa:', confusionMatrix.kappa());
// Producer's accuracy: how much of each real class was mapped correctly
print("Producer's accuracy by class:", confusionMatrix.producersAccuracy());
// User's accuracy: how reliable each mapped class is
print("User's accuracy by class:", confusionMatrix.consumersAccuracy());


// ---------------------------------------------------------------------
// 9. Area of each land cover class in Wake County
// ---------------------------------------------------------------------
var area_stats = ee.Image.pixelArea().divide(1e6)   // km² per pixel
  .addBands(classified)
  .reduceRegion({
    reducer: ee.Reducer.sum().group({groupField: 1, groupName: 'class'}),
    geometry: tb_wake.geometry(),
    scale: 30,
    maxPixels: 1e10
  });

var fc_area = ee.FeatureCollection(ee.List(area_stats.get('groups')).map(function(item){
  item = ee.Dictionary(item);
  var cls = ee.Number(item.get('class')).int();
  return ee.Feature(null, {
    class_name: ee.List(CLASS_NAMES).get(cls),
    area_km2: item.get('sum')
  });
}));

var total_km2 = fc_area.aggregate_sum('area_km2');
fc_area = fc_area.map(function(f){
  return f.set('percent', ee.Number(f.get('area_km2')).divide(total_km2).multiply(100));
});

print('Land cover area in Wake County:', fc_area);
print(ui.Chart.feature.byFeature(fc_area, 'class_name', ['percent'])
  .setChartType('ColumnChart')
  .setOptions({
    title: 'Land cover in Wake County (% of mapped area)',
    vAxis: {title: '% of area'},
    legend: {position: 'none'},
    colors: ['#555555']
  }));
// Note: pixels masked as cloud or shadow are not counted.


// =====================================================================
// FINDINGS (Landsat 8 image from 2015-06-21, 0.22% cloud cover)
// =====================================================================
// Overall accuracy: 88.3%   Kappa: 0.84   (120 validation points)
//
//                Producer's   User's
//   Forest         86.7%      86.7%
//   Water         100.0%     100.0%
//   Urban          82.4%     100.0%
//   Agriculture    86.7%      72.2%
//
// Water was classified perfectly. Almost every error involves
// agriculture: 4 forest and 6 urban validation points were mapped as
// agriculture, and 4 agriculture points were mapped as forest. The
// classifier over-assigns agriculture, probably because lawns, sports
// fields, and young or open forest look like crops in a single summer
// image. The 27% agriculture share of Wake County is therefore likely an
// overestimate.
//
// Near-infrared (SR_B5) was the most important band, followed by
// shortwave infrared (SR_B6) and NDVI.
//
// POSSIBLE IMPROVEMENTS
// - Add images from other seasons: crops are bare in winter, forest
//   and lawns are not.
// - More training points for agriculture and suburban grass.
// - Add elevation or texture as extra inputs.
