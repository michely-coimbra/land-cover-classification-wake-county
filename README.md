# Land Cover Classification of Wake County, NC, with Random Forest

**Can a single summer Landsat image separate forest, water, urban land, and agriculture around Raleigh, and how accurate is the result?**

I classified a Landsat 8 image of Wake County, North Carolina, with a Random Forest classifier in Google Earth Engine, trained on points I digitized by hand, and checked it against a separate set of hand-digitized validation points.

*Course project, GIS 512: Introduction to Environmental Remote Sensing, NC State University · Michely Coimbra*

![Land cover map of Wake County](land_cover_map.png)

## Key findings

**Overall accuracy: 88.3% · Kappa: 0.84** (120 independent validation points)

| Class | Producer's accuracy | User's accuracy |
|---|---|---|
| Forest | 86.7% | 86.7% |
| Water | 100% | 100% |
| Urban | 82.4% | 100% |
| Agriculture | 86.7% | **72.2%** |

*Producer's accuracy: how much of each real class was mapped correctly. User's accuracy: how often a mapped class is actually correct on the ground.*

- **Water was classified perfectly.**
- **Agriculture is the weak spot.** Almost every error involves it: 4 forest points and 6 urban points were mapped as agriculture, and 4 agriculture points were mapped as forest. Only 72% of the pixels labeled agriculture were really agriculture. In a single summer image, suburban lawns, sports fields, and young or open forest can look like crops.
- **Near-infrared light mattered most.** The classifier relied most on near-infrared (band 5), then shortwave infrared (band 6) and NDVI, the bands that best separate vegetation types and water.

### Confusion matrix

| Actual ↓ / Predicted → | Forest | Water | Urban | Agriculture |
|---|---|---|---|---|
| **Forest** | 26 | 0 | 0 | 4 |
| **Water** | 0 | 26 | 0 | 0 |
| **Urban** | 0 | 0 | 28 | 6 |
| **Agriculture** | 4 | 0 | 0 | 26 |

## Land cover in Wake County

![Land cover area](land_cover_area.png)

The classification maps Wake County as about **42% forest, 28% urban, 27% agriculture, and 3% water**. Because agriculture is over-assigned, its true share is likely smaller and the forest and urban shares somewhat larger.

The image is from **June 21, 2015**, the least cloudy summer scene available, so the map shows Wake County as it was then. The county has urbanized considerably since.

## Data

| Data | Earth Engine ID |
|---|---|
| Landsat 8 Collection 2, Level 2 surface reflectance | `LANDSAT/LC08/C02/T1_L2` |
| County boundary (TIGER 2018) | `TIGER/2018/Counties` |
| Training and validation points | Digitized by hand (about 30 per class each; 117 training and 120 validation points) |

## Methods

1. **Image:** selected the least cloudy June–August Landsat 8 scene over Raleigh (cloud cover 0.22%).
2. **Preprocessing:** masked clouds and cloud shadows with the `QA_PIXEL` band and converted the bands to surface reflectance using the Collection 2 scale factors.
3. **Inputs:** six reflectance bands (blue, green, red, near-infrared, and two shortwave infrared) plus NDVI.
4. **Training:** a Random Forest with 100 trees, trained on hand-digitized points for four classes.
5. **Validation:** a separate set of hand-digitized points, used to build a confusion matrix, overall accuracy, kappa, and per-class accuracies.
6. **Area:** total area of each class inside Wake County.

## How it could be improved

- Add images from other seasons. Crop fields are bare in winter while forest and lawns are not, which should reduce the agriculture confusion.
- Add more training points for agriculture and suburban grass, the classes the model confuses.
- Include elevation or texture as additional inputs.

## Run it yourself

The script ([`land_cover_classification_raleigh.js`](land_cover_classification_raleigh.js)) uses training and validation points drawn by hand in the Earth Engine Code Editor, so it needs those point layers to run. The notes at the top of the script explain how to recreate them or load them as assets.

## Tools

Google Earth Engine (JavaScript API) · Landsat 8 · Random Forest
