import sys
sys.path.append(r'/home/ngonlua/Bao_Workspace/Findbot/FindbotMqtt')
# findbot_main.py
import pygame
import math
import time
import os
import re
from supermarket_board import (
    supermarket_layout,
    PRODUCT_CATEGORIES,
)
from enhanced_pathfinding import EnhancedPathFinder
from querylocation import query_findbot_location
# Constants
WIDTH = 1280
HEIGHT = 720
FPS = 60

# Colors
BLACK = (0, 0, 0)
WHITE = (255, 255, 255)
BLUE = (0, 0, 255)
RED = (255, 0, 0)
GREEN = (0, 255, 0)
CYAN = (0, 255, 255)  # Đổi YELLOW thành CYAN để dễ quan sát
ORANGE = (255, 165, 0)
PURPLE = (128, 0, 128)
PINK = (255, 192, 203)
GRAY = (128, 128, 128)
DARK_GRAY = (64, 64, 64)
LIGHT_GRAY = (192, 192, 192)

# Meters per grid cell for text route generation
METERS_PER_CELL = 1.0

class FinalSupermarketFindBot:
    def __init__(self, screen=None, clock=None, start_index: int | None = None):
        self.show_grid = False
        self.font_small = pygame.font.Font(None, 18)
        self.font_medium = pygame.font.Font(None, 22)
        self.font_large = pygame.font.Font(None, 28)
        self.font_title = pygame.font.Font(None, 36)
        
        self.layout = supermarket_layout
        self.pathfinder = EnhancedPathFinder(self.layout)
        
        self.shelf_sprite_raw = None
        self._shelf_sprite_cache = {}
        self._sprite_raw_cache = {}
        self.default_sprite_name = 'shelf2_2.png'
        base_dir = os.path.dirname(__file__)
        self.base_dir = base_dir
        self.shelf_image_dirs = [
            os.path.join(base_dir, 'shelfpicture'),
            os.path.join(base_dir, 'Map', 'shelfpicture'),
            os.path.join(base_dir, 'assets', 'shelves'),
            base_dir,
        ]
        # Trạng thái âm thanh
        self.sound_enabled = True
        try:
            sprite_path = os.path.join(base_dir, self.default_sprite_name)
            self.shelf_sprite_raw = pygame.image.load(sprite_path).convert_alpha()
            self._sprite_raw_cache[self.default_sprite_name] = self.shelf_sprite_raw
        except Exception:
            self.shelf_sprite_raw = None
        
        self.shelf_extra_w_cells = 2
        self.shelf_extra_h_cells = 1
        
        self.userlist = []
        for k, info in PRODUCT_CATEGORIES.items():
            if str(k).lower().startswith('l'):
                for rc in info.get('positions', []) or []:
                    try:
                        r, c = rc
                        self.userlist.append((int(r), int(c)))
                    except Exception:
                        continue        
        
        # Collect entrance positions from PRODUCT_CATEGORIES keys starting with 'entrance'
        self.entrances = [] 
        for k, info in PRODUCT_CATEGORIES.items():
            if str(k).lower().startswith('entrance'):
                for rc in info.get('positions', []) or []:
                    try:
                        r, c = rc
                        self.entrances.append((int(r), int(c)))
                    except Exception:
                        continue
        self.user_pos = self.userlist[start_index-1]
        self.start_index = start_index if isinstance(start_index, int) else None
        self.target_product = None
        self.current_path = []
        self.path_index = 0
        self.selected_category = None
        self.show_help = True
        self.animation_time = 0
        self.path_animation_index = 0
        self.total_searches = 0
        self.total_distance = 0
        self.last_direction = (0, 0)
        self.last_route_text = ""
        
        self.cell_to_desc = {}
        for _cat, _info in PRODUCT_CATEGORIES.items():
            desc = str(_info.get('description') or '').strip()
            for rc in _info.get('positions', []) or []:
                try:
                    r, c = rc
                    self.cell_to_desc[(int(r), int(c))] = desc
                except Exception:
                    continue
        # NEW: map cell -> block (A1, B2, ...)
        self.cell_to_block = {}
        for _cat, _info in PRODUCT_CATEGORIES.items():
            block = str(_info.get('block') or '').strip().upper()
            for rc in _info.get('positions', []) or []:
                try:
                    r, c = rc
                    self.cell_to_block[(int(r), int(c))] = block if block else None
                except Exception:
                    continue
                
        if screen is None:
            self.screen = pygame.display.get_surface()
            if self.screen is None:
                self.screen = pygame.display.set_mode((WIDTH, HEIGHT))
        else:
            self.screen = screen
        self.clock = clock or pygame.time.Clock()
    def _find_adjacent_block(self, r: int, c: int, max_radius: int = 2) -> str | None:
        rows = len(self.layout)
        cols = len(self.layout[0]) if rows else 0
        best = None
        best_dist = 10**9
        for rad in range(1, max_radius + 1):
            for dr in range(-rad, rad + 1):
                for dc in range(-rad, rad + 1):
                    if abs(dr) + abs(dc) != rad:
                        continue
                    nr, nc = r + dr, c + dc
                    if 0 <= nr < rows and 0 <= nc < cols:
                        blk = self.cell_to_block.get((nr, nc))
                        if blk and self._is_block_code(blk):
                            dist = abs(dr) + abs(dc)
                            if dist < best_dist:
                                best = blk
                                best_dist = dist
            if best:
                return best
        return None    
    # Helper: nearest block within a larger radius with a priority for “below” and given side
    def _nearest_block_within(self, r: int, c: int, side: int | None = None, max_radius: int = 5) -> str | None:
        rows = len(self.layout)
        cols = len(self.layout[0]) if rows else 0

        def score(dr, dc):
            # lower score is better
            man = abs(dr) + abs(dc)
            bias = 0
            # prefer below
            if dr > 0:
                bias -= 0.25
            # prefer side (left: side=-1 -> dc<0, right: side=+1 -> dc>0)
            if side is not None and (dc * side) > 0:
                bias -= 0.25
            return (man + bias, man, -dr)  # prioritize manhattan, then bias, then larger dr

        best_blk = None
        best_score = None
        for rad in range(1, max_radius + 1):
            for dr in range(-rad, rad + 1):
                for dc in range(-rad, rad + 1):
                    if abs(dr) + abs(dc) != rad:
                        continue
                    nr, nc = r + dr, c + dc
                    if 0 <= nr < rows and 0 <= nc < cols:
                        blk = self.cell_to_block.get((nr, nc))
                        if blk and self._is_block_code(blk):
                            sc = score(dr, dc)
                            if best_score is None or sc < best_score:
                                best_score = sc
                                best_blk = blk
            if best_blk:
                return best_blk
        return None

    def _find_adjacent_shelf_desc(self, r: int, c: int) -> str | None:
        best_any = None
        for nr, nc in self._neighbors4(r, c):
            if 0 <= nr < len(self.layout) and 0 <= nc < len(self.layout[0]):
                desc = self.cell_to_desc.get((nr, nc))
                if desc:
                    if self._is_ab_desc(desc):
                        return desc
                    if best_any is None:
                        best_any = desc
        return best_any
    def run(self):
        """Main game loop - Không sử dụng vì tích hợp với main.py"""
        pass

    def draw_board(self):
        """Draw the supermarket layout with dark walkways/background"""
        board_width = WIDTH
        board_height = HEIGHT
        cell_width = board_width // len(self.layout[0])
        cell_height = board_height // len(self.layout)
        
        # Checkerboard (caro) base colors
        caro_color1 = (220, 220, 220)  # light
        caro_color2 = (195, 195, 195)  # darker
        for i in range(len(self.layout)):
            for j in range(len(self.layout[i])):
                x = j * cell_width
                y = i * cell_height
                # Alternate colors for caro effect
                color = caro_color1 if (i + j) % 2 == 0 else caro_color2
                pygame.draw.rect(self.screen, color, (x, y, cell_width, cell_height))
        
        if self.show_grid:
            rows = len(self.layout)
            cols = len(self.layout[0])
            for i in range(rows + 1):
                y = i * cell_height
                pygame.draw.line(self.screen, GRAY, (0, y), (board_width, y), 1)
            for j in range(cols + 1):
                x = j * cell_width
                pygame.draw.line(self.screen, GRAY, (x, 0), (x, board_height), 1)


    def _find_turn_corner_desc(self, r: int, c: int, prev_vec: tuple[int, int], next_vec: tuple[int, int]) -> str | None:
        """
        Ưu tiên kệ 'bên trái/phải phía dưới' tại ngã rẽ:
        - Rẽ trái -> góc dưới-trái (ưu tiên AB như 1A/1B), sau đó bất kỳ.
        - Rẽ phải -> góc dưới-phải (ưu tiên AB), sau đó bất kỳ.
        - Chỉ xét các ô có hàng > r (bên dưới giao lộ). Fallback về tìm lân cận cũ nếu không có.
        """
        turn = self._turn_text(prev_vec, next_vec)
        if turn not in ('rẽ trái', 'rẽ phải'):
            return self._find_adjacent_shelf_desc(r, c)

        rows = len(self.layout)
        cols = len(self.layout[0]) if rows else 0
        if rows == 0 or cols == 0:
            return None

        side = -1 if turn == 'rẽ trái' else 1  # trái=-1, phải=+1
        offsets = [
            (1, 1 * side),  # góc dưới-trái/phải (ưu tiên)
            (1, 2 * side),
            (2, 1 * side),
            (2, 2 * side),
            (1, 0),         # ngay dưới giao lộ
            (2, 0),
        ]
        best_any = None
        for dr, dc in offsets:
            nr, nc = r + dr, c + dc
            if 0 <= nr < rows and 0 <= nc < cols and nr > r:
                desc = self.cell_to_desc.get((nr, nc))
                if desc:
                    if self._is_ab_desc(desc):
                        return desc
                    if best_any is None:
                        best_any = desc
        return best_any or self._find_adjacent_shelf_desc(r, c)

    def _get_scaled_shelf_sprite(self, width_px, height_px):
        if not self.shelf_sprite_raw:
            return None
        key = (width_px, height_px)
        sprite = self._shelf_sprite_cache.get(key)
        if sprite is None:
            try:
                sprite = pygame.transform.scale(self.shelf_sprite_raw, key)
                self._shelf_sprite_cache[key] = sprite
            except Exception as e:
                pass
        return sprite

    def _load_sprite_raw_by_name(self, name):
        surf = self._sprite_raw_cache.get(name)
        if surf is not None:
            return surf
        dirs = getattr(self, 'shelf_image_dirs', None)
        if not dirs:
            base_dir = os.path.dirname(__file__)
            dirs = [
                os.path.join(base_dir, 'shelfpicture'),
                os.path.join(base_dir, 'assets', 'shelves'),
                base_dir,
            ]
        for d in dirs:
            p = os.path.join(d, name)
            try:
                if os.path.isfile(p):
                    surf = pygame.image.load(p).convert_alpha()
                    self._sprite_raw_cache[name] = surf
                    return surf
            except Exception:
                continue
        self._sprite_raw_cache[name] = None
        return None

    def _get_scaled_sprite(self, name, width_px, heightPx):
        raw = self._load_sprite_raw_by_name(name)
        if raw is None:
            raw = self._load_sprite_raw_by_name(self.default_sprite_name) or self.shelf_sprite_raw
            if raw is None:
                return None
            name = self.default_sprite_name
        key = (name, width_px, heightPx)
        sprite = self._shelf_sprite_cache.get(key)
        if sprite is None:
            try:
                sprite = pygame.transform.scale(raw, (width_px, heightPx))
                self._shelf_sprite_cache[key] = sprite
            except Exception as e:
                pass
        return sprite

    def _get_scaled_sprite_with_candidates(self, names, width_px, heightPx):
        for n in names:
            sp = self._get_scaled_sprite(n, width_px, heightPx)
            if sp is not None and n != self.default_sprite_name:
                return sp
        return self._get_scaled_sprite(self.default_sprite_name, width_px, heightPx)

    def draw_products(self):
        """Nhóm theo 'block' và chèn một ảnh chuẩn 4x4 cho mỗi block."""
        board_width = WIDTH
        board_height = HEIGHT
        rows = len(self.layout)
        cols = len(self.layout[0]) if rows else 0
        if rows == 0 or cols == 0:
            return
        cell_w = board_width // cols
        cell_h = board_height // rows

        # 1) Gom nhóm theo block
        blocks: dict[str, dict] = {}
        for cat, info in PRODUCT_CATEGORIES.items():
            blk = str(info.get('block') or '').strip().upper()
            if not blk:
                continue
            entry = blocks.setdefault(blk, {'positions': [], 'color': info.get('color', (200, 200, 200))})
            entry['positions'].extend(info.get('positions', []))

        # 2) Vẽ mỗi block bằng một sprite 4x4 cell, đặt gần trung tâm các ô thuộc block
        for blk, entry in blocks.items():
            positions = [tuple(rc) for rc in entry['positions'] if rc]
            if not positions:
                continue
            rs = [r for (r, _) in positions]
            cs = [c for (_, c) in positions]
            min_r, max_r = min(rs), max(rs)
            min_c, max_c = min(cs), max(cs)
            center_r = (min_r + max_r) // 2
            center_c = (min_c + max_c) // 2

            # Determine 4x4 placement (top-left), clamped to board
            top_r = max(0, min(rows - 4, center_r - 2))
            left_c = max(0, min(cols - 4, center_c - 2))

            width_px = 4 * cell_w
            height_px = 4 * cell_h

            # Sprite candidates by block name
            candidates = [
                f"shelf_{blk}.png",
                f"block_{blk}.png",
            ]
            sprite = self._get_scaled_sprite_with_candidates(candidates, width_px, height_px)

            x = left_c * cell_w
            y = top_r * cell_h
            if sprite:
                self.screen.blit(sprite, (x, y))
            else:
                # Fallback: draw colored 4x4 panel
                color = entry.get('color', (200, 200, 200))
                pygame.draw.rect(self.screen, color, (x, y, width_px, height_px))
                pygame.draw.rect(self.screen, WHITE, (x, y, width_px, height_px), 2)

            # Label the block code at its center
            text = self.font_small.render(blk, True, WHITE)
            text_rect = text.get_rect(center=(x + width_px // 2, y + height_px // 2))
            bg_rect = pygame.Rect(text_rect.x - 2, text_rect.y - 1, text_rect.width + 4, text_rect.height + 2)
            pygame.draw.rect(self.screen, BLACK, bg_rect)
            self.screen.blit(text, text_rect)

    def draw_user(self):
        board_width = WIDTH
        board_height = HEIGHT
        cell_width = board_width // len(self.layout[0])
        cell_height = board_height // len(self.layout)
        x = self.user_pos[1] * cell_width + cell_width // 2
        y = self.user_pos[0] * cell_height + cell_height // 2
        pulse = math.sin(self.animation_time * 5) * 2
        radius = 8 + pulse
        pygame.draw.circle(self.screen, DARK_GRAY, (x + 2, y + 2), int(radius))
        pygame.draw.circle(self.screen, RED, (x, y), int(radius))
        pygame.draw.circle(self.screen, WHITE, (x, y), int(radius), 2)
        fb_text = self.font_small.render("FB", True, WHITE)
        fb_rect = fb_text.get_rect(center=(x, y))
        self.screen.blit(fb_text, fb_rect)
        if hasattr(self, 'last_direction') and self.last_direction != (0, 0):
            dx, dy = self.last_direction
            end_x = x + dx * 12
            end_y = y + dy * 12
            pygame.draw.line(self.screen, WHITE, (x, y), (end_x, end_y), 3)

    def draw_path(self):
        if not self.current_path:
            return
        board_width = WIDTH
        board_height = HEIGHT
        cell_width = board_width // len(self.layout[0])
        cell_height = board_height // len(self.layout)
        visible_path_length = len(self.current_path)  # Tạm bỏ animation để vẽ ngay
        points = []
        for i in range(visible_path_length):
            if i >= len(self.current_path):
                break
            row, col = self.current_path[i]
            x = col * cell_width + cell_width // 2
            y = row * cell_height + cell_height // 2
            points.append((x, y))
        if len(points) > 1:
            for i in range(len(points) - 1):
                pygame.draw.line(self.screen, RED, points[i], points[i + 1], 8)
        for i, point in enumerate(points):
            if i < visible_path_length - 1:
                pulse = math.sin(self.animation_time * 3 + i * 0.5) * 2
                radius = 5 + pulse
                pygame.draw.circle(self.screen, CYAN, point, int(radius))
        if self.current_path and visible_path_length == len(self.current_path):
            target_row, target_col = self.current_path[-1]
            x = target_col * cell_width + cell_width // 2
            y = target_row * cell_height + cell_height // 2
            pulse = math.sin(self.animation_time * 4) * 4
            radius = 15 + pulse
            pygame.draw.circle(self.screen, GREEN, (x, y), int(radius))
            pygame.draw.circle(self.screen, WHITE, (x, y), int(radius), 3)
            pygame.draw.line(self.screen, WHITE, (x - 10, y), (x + 10, y), 3)
            pygame.draw.line(self.screen, WHITE, (x, y - 10), (x, y + 10), 3)

    def draw_entrance(self):
        board_width = WIDTH
        board_height = HEIGHT
        cell_width = board_width // len(self.layout[0])
        cell_height = board_height // len(self.layout)
        if not hasattr(self, 'entrances') or not self.entrances:
            return
        # Draw a box with 'E' symbol and label for each entrance
        for (r, c) in self.entrances:
            x = c * cell_width + cell_width // 2
            y = r * cell_height + cell_height // 2
            box_w = cell_width - 8
            box_h = cell_height - 8
            box_rect = pygame.Rect(x - box_w // 2, y - box_h // 2, box_w, box_h)
            pygame.draw.rect(self.screen, GREEN, box_rect, border_radius=8)
            pygame.draw.rect(self.screen, WHITE, box_rect, 2, border_radius=8)
            # Draw 'E' symbol inside the box
            e_text = self.font_medium.render("E", True, WHITE)
            e_rect = e_text.get_rect(center=(x, y))
            self.screen.blit(e_text, e_rect)
            # Draw label above each entrance
            label_y = y - box_h // 2 - 18
            entrance_text = self.font_medium.render("LỐI VÀO", True, WHITE)
            entrance_rect = entrance_text.get_rect(center=(x, label_y))
            bg_rect = pygame.Rect(entrance_rect.x - 6, entrance_rect.y - 4, entrance_rect.width + 12, entrance_rect.height + 8)
            pygame.draw.rect(self.screen, BLACK, bg_rect)
            pygame.draw.rect(self.screen, WHITE, bg_rect, 2)
            self.screen.blit(entrance_text, entrance_rect)

    def set_start_by_index(self, index: int) -> bool:
        """Update starting position using the Nth start point (1-based). Returns True on success."""
        if isinstance(index, int) and 1 <= index <= 13:
            rc = self.userlist.get(index)
            if rc:
                self.user_pos = tuple(rc)
                self.start_index = index
                return True
        return False
    def render_once(self):
        """Vẽ một khung hình đầy đủ dựa trên trạng thái hiện tại."""
        # Nếu có nền riêng thì bỏ fill; draw_board đã vẽ nền
        # self.screen.fill(BLACK)
        self.draw_board()
        self.draw_products()
        self.draw_path()
        self.draw_user()
        self.draw_entrance()
        pygame.display.flip()

    def display_for(self, seconds: float = 10.0, freeze: bool = True):
        """
        Giữ nguyên (hoặc tiếp tục animate nếu freeze=False) màn hình trong 'seconds' giây.
        - freeze=True: không cập nhật animation_time (khung hình tĩnh, tránh nhấp nháy).
        - freeze=False: vẫn cập nhật animation/nhịp vẽ.
        """
        end = time.time() + seconds
        # Vẽ khung đầu để đảm bảo hiển thị ngay lập tức
        self.render_once()
        while time.time() < end:
            for event in pygame.event.get():
                if event.type == pygame.QUIT:
                    return
                if event.type == pygame.KEYDOWN and event.key == pygame.K_ESCAPE:
                    return
            if freeze:
                # Giữ khung hình tĩnh, vẫn giới hạn FPS để không ăn CPU
                self.clock.tick(FPS)
            else:
                dt = self.clock.tick(FPS) / 1000.0
                self.update_animations(dt)
            self.render_once()

    def move_user(self, direction):
        """Move user in the specified direction"""
        # Implement move_user logic if needed
        pass

    def find_path_to_product(self, category):
        if category not in PRODUCT_CATEGORIES:
            return
        info = PRODUCT_CATEGORIES[category]
        product_positions = info['positions']
        result = self.pathfinder.find_nearest_shelf_access(self.user_pos, product_positions)
        if result:
            target_pos, path, distance = result
            self.current_path = path
            self.path_animation_index = 0
            self.total_searches += 1
            self.total_distance += distance
            self.last_route_text = self._clean_route_text(self.build_text_route())
            try:
                route_path = os.path.join(self.base_dir, 'route.txt')
                _ = self.save_text_route(route_path)
            except Exception:
                pass
            # Giữ nguyên màn hình map ~10s
            self.render_once()
            self.display_for(10, freeze=True)
        else:
            self.current_path = []

    def generate_directions(self):
        if not self.current_path or len(self.current_path) < 2:
            return ["Đã đến nơi!!!"]
        directions = []
        path_directions = []
        for i in range(len(self.current_path) - 1):
            current_pos = self.current_path[i]
            next_pos = self.current_path[i + 1]
            dr = next_pos[0] - current_pos[0]
            dc = next_pos[1] - current_pos[1]
            if dr == 0 and dc == 1:
                path_directions.append("PHẢI")
            elif dr == 0 and dc == -1:
                path_directions.append("TRÁI")
            elif dr == 1 and dc == 0:
                path_directions.append("XUỐNG")
            elif dr == -1 and dc == 0:
                path_directions.append("LÊN")
        if not path_directions:
            return ["Đã đến nơi!!!"]
        i = 0
        while i < len(path_directions):
            current_dir = path_directions[i]
            count = 1
            while i + count < len(path_directions) and path_directions[i + count] == current_dir:
                count += 1
            if i == 0:
                if current_dir == "LÊN":
                    directions.append(f"Đi thẳng {count} bước")
                elif current_dir == "XUỐNG":
                    directions.append(f"Đi thẳng {count} bước")
                elif current_dir == "TRÁI":
                    directions.append(f"Rẽ trái {count} bước")
                elif current_dir == "PHẢI":
                    directions.append(f"Rẽ phải {count} bước")
            else:
                prev_dir = path_directions[i - 1]
                if current_dir != prev_dir:
                    if current_dir == "TRÁI":
                        directions.append(f"Rẽ trái {count} bước")
                    elif current_dir == "PHẢI":
                        directions.append(f"Rẽ phải {count} bước")
                    elif current_dir == "LÊN":
                        directions.append(f"Đi lên {count} bước")
                    elif current_dir == "XUỐNG":
                        directions.append(f"Đi xuống {count} bước")
                else:
                    directions.append(f"Đi thẳng {count} bước")
            i += count
        directions.append("Đã đến nơi!!!")
        return directions

    def _is_ab_desc(self, desc: str) -> bool:
        d = (desc or '').strip().upper()
        return len(d) >= 2 and d[-1] in ('A', 'B') and d[:-1].isdigit()
    # NEW: block helpers
    def _is_block_code(self, s: str) -> bool:
        if not s:
            return False
        d = s.strip().upper()
        return re.match(r'^[A-Z]+\d+$', d) is not None

    def _neighbors4(self, r, c):
        return [
            (r - 1, c),
            (r + 1, c),
            (r, c - 1),
            (r, c + 1),
        ]

    def _find_adjacent_shelf_desc(self, r: int, c: int) -> str | None:
        best_any = None
        for nr, nc in self._neighbors4(r, c):
            if 0 <= nr < len(self.layout) and 0 <= nc < len(self.layout[0]):
                desc = self.cell_to_desc.get((nr, nc))
                if desc:
                    if self._is_ab_desc(desc):
                        return desc
                    if best_any is None:
                        best_any = desc
        return best_any
    # NEW: ưu tiên block tại góc rẽ "bên dưới-trái/phải"
    def _find_turn_corner_block(self, r: int, c: int, prev_vec: tuple[int, int], next_vec: tuple[int, int]) -> str | None:
        turn = self._turn_text(prev_vec, next_vec)
        if turn not in ('rẽ trái', 'rẽ phải'):
            # Không phải rẽ -> lấy gần nhất quanh giao lộ
            return self._find_adjacent_block(r, c, max_radius=2)

        rows = len(self.layout)
        cols = len(self.layout[0]) if rows else 0
        if rows == 0 or cols == 0:
            return None

        side = -1 if turn == 'rẽ trái' else 1  # trái=-1, phải=+1

        # 1) Quét “hình nón” ưu tiên dưới-trái/phải (dr > 0, dc theo side), tăng dần bán kính
        max_rad = 5
        for rad in range(1, max_rad + 1):
            # các điểm dưới-trái/phải xung quanh
            candidates = []
            # đường chéo ưu tiên
            candidates.append((rad, side * rad))
            # lệch chéo một chút
            if rad - 1 >= 1:
                candidates.append((rad, side * (rad - 1)))
            candidates.append((rad, side * (rad + 1)))
            # ngay bên dưới
            candidates.append((rad, 0))
            # mở rộng thêm một vài điểm trong bán kính này
            for off in range(1, rad):
                candidates.append((rad, side * off))
            # duyệt
            for dr, dc in candidates:
                nr, nc = r + dr, c + dc
                if 0 <= nr < rows and 0 <= nc < cols:
                    blk = self.cell_to_block.get((nr, nc))
                    if blk and self._is_block_code(blk):
                        return blk

        # 2) Fallback: tìm block gần nhất trong bán kính, ưu tiên phía dưới và theo side
        blk = self._nearest_block_within(r, c, side=side, max_radius=6)
        if blk:
            return blk

        # 3) Fallback cuối: lân cận nhỏ
        return self._find_adjacent_block(r, c, max_radius=2)

    def _segments_from_path(self, path):
        if not path or len(path) < 2:
            return []
        segs = []
        i = 0
        r0, c0 = path[0]
        r1, c1 = path[1]
        cur = (r1 - r0, c1 - c0)
        length = 1
        start_idx = 0
        for k in range(1, len(path) - 1):
            ra, ca = path[k]
            rb, cb = path[k + 1]
            d = (rb - ra, cb - ca)
            if d == cur:
                length += 1
            else:
                segs.append((cur, length, start_idx, k))
                cur = d
                length = 1
                start_idx = k
        segs.append((cur, length, start_idx, len(path) - 1))
        return segs

    def _turn_text(self, prev_dir, next_dir) -> str:
        mapping = {
            ((-1, 0), (0, 1)): 'rẽ phải',
            ((-1, 0), (0, -1)): 'rẽ trái',
            ((0, 1), (1, 0)): 'rẽ phải',
            ((0, 1), (-1, 0)): 'rẽ trái',
            ((1, 0), (0, -1)): 'rẽ phải',
            ((1, 0), (0, 1)): 'rẽ trái',
            ((0, -1), (-1, 0)): 'rẽ phải',
            ((0, -1), (1, 0)): 'rẽ trái',
        }
        return mapping.get((prev_dir, next_dir), 'rẽ')

    def build_text_route(self, meters_per_cell: float | None = None, initial_heading: tuple[int, int] | None = None) -> str:
        """
        Sinh chuỗi chỉ đường:
        - Câu đầu theo hướng ban đầu (rẽ trái/phải/quay đầu/đi thẳng).
        - Các bước rẽ chèn "tại kệ <BLOCK>" (BLOCK lấy từ PRODUCT_CATEGORIES['block']).
        - Không dùng description trong text chỉ đường.
        - Ghép các mệnh đề bằng dấu phẩy.
        """
        path = self.current_path
        if not path or len(path) < 2:
            return "Bạn đang ở vị trí đích"

        mpc = meters_per_cell if meters_per_cell is not None else METERS_PER_CELL
        segs = self._segments_from_path(path)
        if not segs:
            return "Bạn đang ở vị trí đích"

        parts: list[str] = []

        # Hướng ban đầu
        valid_dirs = {(-1, 0), (1, 0), (0, -1), (0, 1)}
        heading: tuple[int, int] | None = None
        if initial_heading in valid_dirs:
            heading = initial_heading
        elif getattr(self, 'last_direction', (0, 0)) in valid_dirs:
            heading = self.last_direction
        else:
            heading = (-1, 0)

        # Đoạn đầu
        first_vec, first_steps, s_idx, e_idx = segs[0]
        dist_m = int(round(first_steps * mpc))

        def opposite(v: tuple[int, int]) -> tuple[int, int]:
            return (-v[0], -v[1])

        if heading == first_vec:
            if dist_m > 0:
                parts.append(f"Đi thẳng {dist_m} mét")
        elif heading == opposite(first_vec):
            if dist_m > 0:
                parts.append(f"Quay đầu rồi đi thẳng {dist_m} mét")
            else:
                parts.append("Quay đầu")
        else:
            turn_txt = self._turn_text(heading, first_vec)
            turn_txt_cap = turn_txt[0].upper() + turn_txt[1:] if turn_txt else "Rẽ"
            # Không chèn "tại kệ ..." cho câu rẽ đầu tiên
            clause = turn_txt_cap
            if dist_m > 0:
                clause += f" đi thẳng {dist_m} mét"
            parts.append(clause)

        # Các đoạn tiếp theo
        for i in range(1, len(segs)):
            prev_vec, _, _, _ = segs[i - 1]
            dvec, steps, s_idx, _ = segs[i]
            turn = self._turn_text(prev_vec, dvec)
            tr, tc = path[s_idx]
            blk = self._find_turn_corner_block(tr, tc, prev_vec, dvec)
            dist_m = int(round(steps * mpc))
            clause = f"{turn}"
            if blk:
                clause += f" tại kệ {blk}, "
            if dist_m > 0:
                clause += f"đi thẳng {dist_m} mét"
            parts.append(clause)

        # Thêm câu kết
        parts.append("bạn sẽ đến nơi")

        # Nếu mệnh đề ngay trước câu kết là "rẽ ... đi thẳng 1 mét" và KHÔNG có "tại kệ", thì bỏ
        if len(parts) >= 2:
            prev_clause = parts[-2]
            if re.match(r'^rẽ\s+(?:trái|phải)(?:\s+tại kệ\s+[A-Z]+\d+)?\s+đi thẳng\s+1\s+mét$',
                        prev_clause, flags=re.IGNORECASE):
                parts.pop(-2)


        return ', '.join(parts).strip()

    def _clean_route_text(self, text: str) -> str:
        """
        Hậu xử lý: rút gọn đuôi ", rẽ (trái|phải) (tại kệ X)? đi thẳng 1 mét, bạn sẽ đến nơi"
        thành ", bạn sẽ đến nơi"
        """
        # Biến thể có dấu phẩy
        text = re.sub(
            r',\s*rẽ\s+(?:trái|phải)(?:\s+tại kệ\s+[A-Z]+\d+)?\s+đi thẳng\s+1\s+mét,\s*bạn sẽ đến nơi\s*$',
            ', bạn sẽ đến nơi',
            text,
            flags=re.IGNORECASE
        ).strip()
        # Biến thể không có dấu phẩy ở trước cụm rẽ
        pattern = r'(?:\s|^)rẽ\s+(?:trái|phải)(?:\s+tại kệ\s+[A-Z]+\d+)?\s+đi thẳng\s+1\s+mét(?:\s+bạn sẽ đến nơi)?\s*$'
        text = re.sub(pattern, ' Bạn sẽ đến nơi', text, flags=re.IGNORECASE).strip()

        # NEW: Remove trailing 'rẽ ... tại kệ ... đi thẳng 1 mét' before 'bạn sẽ đến nơi' (with or without comma)
        text = re.sub(
            r'(,\s*)?rẽ\s+(trái|phải)\s+tại kệ\s+[A-Z]+\d+,?\s+đi thẳng\s+1\s+mét,?\s*bạn sẽ đến nơi\s*$',
            ', bạn sẽ đến nơi',
            text,
            flags=re.IGNORECASE
        ).strip()
        return text
    def save_text_route(self, filepath: str, meters_per_cell: float | None = None) -> str:
        text = self.build_text_route(meters_per_cell)
        # Hậu xử lý để bỏ đuôi "rẽ (trái|phải) đi thẳng 1 mét"
        text = self._clean_route_text(text)
        try:
            with open(filepath, 'w', encoding='utf-8') as f:
                f.write(text + "\n")
        except Exception as e:
            return f"Lỗi ghi file: {e}"
        return filepath

    def _resolve_positions_for_shelf(self, shelf):
        """Resolve shelf positions by the category 'description' field only.

        Input:
          - shelf: str, the expected value of info['description'] (e.g., '1A', '2A'), case-insensitive.

        Returns:
          - (positions, label) where positions aggregates all unique cells from categories
            whose info['description'] equals the provided shelf name (case-insensitive).
          - (None, None) if no category matches by description or no positions are found.
        """
        if not isinstance(shelf, str):
            return None, None
        shelf_in = shelf.strip()
        if not shelf_in:
            return None, None

        target_lower = shelf_in.lower()
        pos_set = set()
        label = None

        for _k, info in PRODUCT_CATEGORIES.items():
            desc = str(info.get('description') or '').strip()
            if desc and desc.lower() == target_lower:
                for rc in (info.get('positions', []) or []):
                    try:
                        r, c = rc
                        pos_set.add((int(r), int(c)))
                    except Exception:
                        continue
                if label is None:
                    label = f"kệ {desc.upper()}" if desc else desc

        if not pos_set:
            return None, None
        positions = sorted(pos_set)
        return positions, (label or shelf_in)
        
    def find_path_to_positions(self, positions, label: str | None = None):
        if not positions:
            self.current_path = []
            return False
        product_positions = [tuple(p) for p in positions]
        result = self.pathfinder.find_nearest_shelf_access(self.user_pos, product_positions)
        if result:
            target_pos, path, distance = result
            self.current_path = path
            self.path_animation_index = 0
            self.total_searches += 1
            self.total_distance += distance
            self.last_route_text = self._clean_route_text(self.build_text_route())
            try:
                route_path = os.path.join(self.base_dir, 'route.txt')
                _ = self.save_text_route(route_path)
            except Exception:
                pass
            return True
        else:
            self.current_path = []
            return False
    def update_animations(self, dt):
        self.animation_time += dt
        if self.current_path and self.path_animation_index < len(self.current_path):
            self.path_animation_index += dt * 50  # Tăng tốc độ animation
    def update_routing(self, dt):
        self.update_animations(dt)
def open_gui_and_route_to_shelf(shelf, start_index: int ,screen=None, clock=None) -> 'FinalSupermarketFindBot':
    index = query_findbot_location("F1")
    bot = FinalSupermarketFindBot(screen=screen, clock=clock, start_index=index)
    pos, label = bot._resolve_positions_for_shelf(shelf)
    if pos:
        bot.find_path_to_positions(pos, label=label)
    return bot

def open_gui_with_start_index(start_index: int, screen=None, clock=None) -> 'FinalSupermarketFindBot':
    """Create bot starting from the Nth start point (1-based)."""
    return FinalSupermarketFindBot(screen=screen, clock=clock, start_index=start_index)
