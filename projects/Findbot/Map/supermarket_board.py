import json

try:
    with open('/home/ngonlua/Bao_Workspace/Findbot/Map/datamap/layout.json', 'r') as file:
        supermarket_layout = json.load(file)
except Exception as e:
    print(f"Error reading layout.json: {e}")
    supermarket_layout = []

try:
    with open('/home/ngonlua/Bao_Workspace/Findbot/Map/datamap/map_data.json', 'r') as file:
        json_content = json.load(file)
    PRODUCT_CATEGORIES = {}
    for key, value in json_content.items():
        PRODUCT_CATEGORIES[key] = {
            'positions': [tuple(pos) for pos in value['positions']],
            'color': tuple(value['color']),
            'description': value['description'],
            'block': value['block']
        }
except Exception as e:
    print(f"Error reading map_data.json: {e}")
    PRODUCT_CATEGORIES = {}
