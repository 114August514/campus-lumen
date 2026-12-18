import { createTheme } from "@mui/material/styles";

const sans='Inter, system-ui, "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", "Sarasa Gothic SC", sans-serif';

export const theme = createTheme({
  cssVariables: true,
  palette: {
    mode:"light",
    primary:{main:"#075DC5",light:"#EDF4FF",dark:"#064B9D",contrastText:"#fff"},
    secondary:{main:"#596575",light:"#F2F4F7",dark:"#344054"},
    background:{default:"#F7F8FA",paper:"#fff"},
    text:{primary:"#1C2331",secondary:"#596575"},
    divider:"#E3E7ED",
    success:{main:"#23705B"},warning:{main:"#895A13"},error:{main:"#AC333C"},
  },
  shape:{borderRadius:8},
  typography:{
    fontFamily:sans,
    h1:{fontSize:"clamp(1.625rem, 2.25vw, 2rem)",fontWeight:600,lineHeight:1.36},
    h2:{fontSize:"1.5rem",fontWeight:600,lineHeight:1.45},
    h3:{fontSize:"1.375rem",fontWeight:600,lineHeight:1.5},
    h4:{fontSize:"1.125rem",fontWeight:600,lineHeight:1.5},
    h6:{fontSize:"1rem",fontWeight:600,lineHeight:1.6},
    subtitle1:{fontSize:"0.9375rem",fontWeight:600,lineHeight:1.6},
    subtitle2:{fontSize:"0.875rem",fontWeight:600,lineHeight:1.55},
    body1:{fontSize:"1rem",lineHeight:1.75},
    body2:{fontSize:"0.875rem",lineHeight:1.65},
    button:{fontSize:"0.875rem",fontWeight:500,textTransform:"none"},
    caption:{fontSize:"0.8125rem",lineHeight:1.55},
  },
  components:{
    MuiCssBaseline:{styleOverrides:{
      body:{minWidth:320,backgroundColor:"#fff",textRendering:"optimizeLegibility"},
      "::selection":{background:"#D8E9FF"},
    }},
    MuiButtonBase:{defaultProps:{disableRipple:true}},
    MuiButton:{defaultProps:{disableElevation:true},styleOverrides:{
      root:{minHeight:38,paddingInline:14,borderRadius:8},
      sizeSmall:{minHeight:34,paddingInline:10,fontSize:"0.84375rem"},
      outlined:{borderColor:"#CDD6E2"},
    }},
    MuiIconButton:{styleOverrides:{root:{borderRadius:7,color:"#596575"}}},
    MuiPaper:{styleOverrides:{rounded:{borderRadius:10}}},
    MuiDialog:{styleOverrides:{paper:{borderRadius:14,boxShadow:"0 16px 64px rgba(16, 32, 60, 0.16)"},
      paperFullScreen:{borderRadius:0,boxShadow:"none"}}},
    MuiDialogTitle:{styleOverrides:{root:{fontSize:"1.125rem",lineHeight:1.55,paddingBlock:18}}},
    MuiDialogActions:{styleOverrides:{root:{padding:"12px 20px"}}},
    MuiBackdrop:{styleOverrides:{root:{backgroundColor:"rgba(21,32,49,0.30)"}}},
    MuiChip:{styleOverrides:{root:{borderRadius:5,fontWeight:500},sizeSmall:{fontSize:"0.78rem"}}},
    MuiOutlinedInput:{styleOverrides:{notchedOutline:{borderColor:"#B4BFCC"}}},
    MuiTabs:{styleOverrides:{indicator:{height:2}}},
    MuiTab:{styleOverrides:{root:{fontSize:"0.875rem",minHeight:42}}},
    MuiListItemButton:{styleOverrides:{root:{borderRadius:7}}},
    MuiCheckbox:{defaultProps:{size:"small"}},
    MuiAlert:{styleOverrides:{root:{borderRadius:8,fontSize:"0.875rem"}}},
  },
});
