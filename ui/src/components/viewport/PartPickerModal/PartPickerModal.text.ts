/**
 * PartPickerModal.text -- the help text of the picker's info popover: the keyboard's keys, the parts of the board and a
 * source's place.
 */

export const WALL_INFO_TEXT =
  ' The microcontroller, the TRRS jack and the power switch are parts of the board, not of a key: the first two stand on '
  + 'their mount on a wall of the case, the switch is a socket the wall is cut for. A board holds as many of each as fit. A PCB board\'s encoders are parts of the board too: each is a socket in the faceplate at its record on '
  + 'the PCB, and one with a green border has the PCB socket. Tap one to read about it. With no part selected in the viewport, Add places a new one of the part tapped, or with none tapped of the part shown with the frame, on the board (at its landing point, from where '
  + 'the Edit menu moves it), whatever is selected. Apply puts the part tapped in the place of the placed part selected, or of the only one of its kind the board holds; '
  + 'with several and none selected it is greyed until you select which one. Remove takes the selected part off. Left, Both and Right choose the half it '
  + 'goes to. On a PCB board an MCU with a green border fits its controller bay, and the first MCU is the board\'s controller; Mount sets the face of the PCB it '
  + 'mounts to and Face which way its components point. With a footprint of the PCB selected in the viewport (an MCU bay, a TRRS, any part\'s), Add '
  + 'places the part on that footprint on the halves chosen (Both: the same footprint of the other half), and Apply swaps the part standing there; a '
  + 'footprint holds one part on its top face and one on its underside. A selected part also comes off with Delete.';

export const INFO_TEXT =
  'The chips are the categories of parts; All shows one card per category with a dropdown of its parts, and the search reads '
  + 'across every category. Choose what sits in the selected keys: their part, the socket the part sits in, the cap size and the cap style. Tap '
  + 'a part to select it: the panel shows the part and its socket beside it. Tap the socket\'s image to open the strip of '
  + 'that part\'s sockets, and tap one to change it; a socket the board cannot take is not listed. Nothing changes until '
  + 'you press Apply, which sets the keys in one undo step; the part, the socket, the cap size and the cap style each '
  + 'work alone. With keys selected, Apply sets those keys (under Both halves also each key\'s twin). With none '
  + 'selected, tap the part the board uses and Apply sets every key on the board that holds it. A value the keys do '
  + 'not all share reads MIXED. A part greyed out has no socket for this board; its info button says why. A part that '
  + 'strikes the case or a neighbour is named by the collisions bar. Apply leaves the picker open for the next change; '
  + 'the close button, Cancel and Escape close it.';

export const SOURCE_INFO_TEXT =
  'The cards are the parts this place takes. Tap one to read about it and to see the socket it is set in. Add puts a new '
  + 'one of the part tapped on the place, nearest its centre clear of the parts already there, and selects it; the Edit '
  + 'menu and the gizmo move it from there. '
  + 'Apply puts the part tapped in the place of the selected part, where it stands. Remove takes the selected part off. '
  + 'A part placed off its place is named by the collisions bar. Cancel, Escape and the close button change nothing.';
